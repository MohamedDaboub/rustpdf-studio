use crate::errors::{AppError, AppResult};
use crate::ocr_engine;
use crate::services::AppState;
use crate::storage::TempWorkspace;
use flate2::read::GzDecoder;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tauri::State;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

fn engine(state: &AppState) -> AppResult<Command> {
    let mut command = Command::from(ocr_engine::command(&state.current_settings())?);
    command.kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    Ok(command)
}

fn valid_lang(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 48
        && s != "osd"
        && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
}

#[tauri::command]
pub async fn ocr_languages(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    if ocr_engine::BUNDLED
        && state
            .current_settings()
            .tesseract_path
            .as_deref()
            .is_none_or(|s| s.trim().is_empty())
    {
        return Ok(vec!["fra".into(), "eng".into(), "ara".into()]);
    }
    let (_, languages) = installed(&mut engine(&state)?).await?;
    Ok(languages)
}

async fn installed(command: &mut Command) -> AppResult<(PathBuf, Vec<String>)> {
    let mut list = Command::new(command.as_std().get_program());
    for (key, value) in command.as_std().get_envs() {
        if let Some(value) = value {
            list.env(key, value);
        }
    }
    #[cfg(windows)]
    list.creation_flags(0x08000000);
    let result = tokio::time::timeout(
        Duration::from_secs(10),
        list.kill_on_drop(true).arg("--list-langs").output(),
    )
    .await
    .map_err(|_| AppError::Processing("Délai de détection des langues dépassé.".into()))??;
    let output = String::from_utf8_lossy(&result.stdout);
    let path = PathBuf::from(
        output
            .lines()
            .next()
            .and_then(|line| line.split('"').nth(1))
            .unwrap_or_default(),
    );
    let mut languages: Vec<_> = output
        .lines()
        .map(str::trim)
        .filter(|lang| valid_lang(lang))
        .map(str::to_owned)
        .collect();
    if !result.status.success() || !path.is_absolute() || !path.join("pdf.ttf").is_file() {
        return Err(AppError::Processing(
            "La police pdf.ttf est introuvable. Vérifiez le dossier tessdata de Tesseract 5."
                .into(),
        ));
    }
    languages.extend(["fra".to_owned(), "eng".to_owned(), "ara".to_owned()]);
    languages.sort();
    languages.dedup();
    Ok((path, languages))
}

fn models(path: PathBuf, languages: Vec<String>, lang: String) -> AppResult<TempWorkspace> {
    let ws = TempWorkspace::create(&std::env::temp_dir(), "ocr_models")?;
    std::fs::copy(path.join("pdf.ttf"), ws.child("pdf.ttf"))?;
    for code in lang.split('+') {
        if !languages.iter().any(|l| l == code) {
            return Err(AppError::Validation("Modèle OCR non disponible.".into()));
        }
        let name = format!("{code}.traineddata");
        let dest = ws.child(&name);
        let Some(bytes) = ocr_engine::model(code) else {
            std::fs::copy(path.join(name), dest)?;
            continue;
        };
        std::io::copy(
            &mut GzDecoder::new(bytes),
            &mut std::fs::File::create(dest)?,
        )?;
    }
    Ok(ws)
}

async fn recognize(mut cmd: Command, lang: &str, dpi: u32, data: &[u8]) -> AppResult<Vec<u8>> {
    if lang.split('+').count() > 4 || !lang.split('+').all(valid_lang) || !(72..=400).contains(&dpi)
    {
        return Err(AppError::Validation(
            "Langue ou résolution OCR incorrecte.".into(),
        ));
    }
    if data.len() > 64 * 1024 * 1024 || data.len() < 24 || !data.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err(AppError::Validation(
            "PNG de 64 Mio maximum attendu.".into(),
        ));
    }
    let width = u32::from_be_bytes(data[16..20].try_into().unwrap());
    let height = u32::from_be_bytes(data[20..24].try_into().unwrap());
    if width.max(height) > 8000 || width.saturating_mul(height) > 20_000_000 {
        return Err(AppError::Validation("Page OCR trop grande.".into()));
    }
    // Ask Tesseract for its invisible Unicode PDF layer. No temporary copy of a page is written.
    let embedded = cmd.as_std().get_envs().find_map(|(k, v)| {
        (k == "TESSDATA_PREFIX")
            .then_some(v)
            .flatten()
            .map(PathBuf::from)
    });
    let ws;
    let model_path = if let Some(path) = embedded {
        if !lang.split('+').all(|c| ocr_engine::model(c).is_some()) {
            return Err(AppError::Validation(
                "Langue absente du moteur intégré.".into(),
            ));
        }
        path
    } else {
        let (path, languages) = installed(&mut cmd).await?;
        let codes = lang.to_owned();
        ws = tokio::task::spawn_blocking(move || models(path, languages, codes))
            .await
            .map_err(|e| AppError::Processing(e.to_string()))??;
        ws.path().to_path_buf()
    };
    let mut child = cmd
        .current_dir(&model_path)
        .args([
            "stdin",
            "stdout",
            "--tessdata-dir",
            ".",
            "-l",
            lang,
            "--dpi",
            &dpi.to_string(),
            "-c",
            "textonly_pdf=1",
            "-c",
            "tessedit_create_pdf=1",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;
    let mut writer = child
        .stdin
        .take()
        .ok_or_else(|| AppError::Processing("Entrée de Tesseract inaccessible.".into()))?;
    let (sent, output) = tokio::join!(
        async move { writer.write_all(data).await },
        child.wait_with_output()
    );
    let output = output?;
    if !output.status.success() || !output.stdout.starts_with(b"%PDF-") {
        return Err(AppError::Processing(format!(
            "Tesseract n’a pas produit de couche PDF. {}",
            String::from_utf8_lossy(&output.stderr)
                .chars()
                .take(400)
                .collect::<String>()
        )));
    }
    sent?;
    Ok(output.stdout)
}

#[tauri::command]
pub async fn ocr_page(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> AppResult<tauri::ipc::Response> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err(AppError::Validation("Page PNG attendue.".into()));
    };
    let lang = request
        .headers()
        .get("x-ocr-lang")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    let dpi = request
        .headers()
        .get("x-ocr-dpi")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .unwrap_or_default();
    let pdf = tokio::time::timeout(Duration::from_secs(120), async {
        let settings = state.current_settings();
        let cmd = tokio::task::spawn_blocking(move || ocr_engine::command(&settings))
            .await
            .map_err(|e| AppError::Processing(e.to_string()))??;
        recognize(Command::from(cmd), lang, dpi, data).await
    })
    .await
    .map_err(|_| {
        AppError::Processing("Le traitement de cette page a dépassé deux minutes.".into())
    })??;
    Ok(tauri::ipc::Response::new(pdf))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn permitted_languages() {
        assert!(valid_lang("fra"));
        assert!(valid_lang("chi_sim"));
        for value in ["", "osd", "--help", "../fra", "fra+eng"] {
            assert!(!valid_lang(value));
        }
    }
    #[tokio::test]
    #[ignore = "Requires a STUDIO_OCR_PNG fixture"]
    async fn invisible_page() {
        let settings = crate::config::AppSettings::default_with_dirs(&std::env::temp_dir());
        let cmd = ocr_engine::command(&settings).unwrap();
        if ocr_engine::BUNDLED {
            assert!(cmd
                .get_program()
                .to_string_lossy()
                .contains("rps_ocr_runtime_"));
        }
        let fixture = PathBuf::from(std::env::var("STUDIO_OCR_PNG").unwrap());
        let data = std::fs::read(&fixture).unwrap();
        if ocr_engine::BUNDLED {
            use std::io::Read;
            let mut probe = Command::from(ocr_engine::command(&settings).unwrap());
            let (_, languages) = installed(&mut probe).await.unwrap();
            for lang in ["eng", "fra", "ara"] {
                assert!(languages.iter().any(|l| l == lang));
            }
            let text = crate::modules::image::run_ocr(&fixture, "fra+eng", &settings).unwrap();
            assert!(text.contains("STUDIO"));
            let ws = TempWorkspace::create(&std::env::temp_dir(), "ocr_test").unwrap();
            let pdf = ws.child("scan.pdf");
            let word = ws.child("scan.docx");
            crate::modules::pdf::convert::images_to_pdf(
                &[fixture],
                &pdf,
                "a4",
                20.0,
                &crate::jobs::CancelToken::default(),
                |_, _| {},
            )
            .unwrap();
            crate::modules::office::pdf_to_docx_ocr(&pdf, &word, &settings).unwrap();
            let mut archive = zip::ZipArchive::new(std::fs::File::open(word).unwrap()).unwrap();
            let mut xml = String::new();
            archive
                .by_name("word/document.xml")
                .unwrap()
                .read_to_string(&mut xml)
                .unwrap();
            assert!(xml.contains("STUDIO"));
        }
        let output = recognize(Command::from(cmd), "fra+eng+ara", 200, &data)
            .await
            .unwrap();
        let doc = lopdf::Document::load_mem(&output).unwrap();
        assert_eq!(doc.get_pages().len(), 1);
        assert!(doc.extract_text(&[1]).unwrap().contains("STUDIO"));
        ocr_engine::cleanup();
    }
}
