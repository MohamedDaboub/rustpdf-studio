use crate::config::AppSettings;
use crate::errors::{AppError, AppResult};
use std::path::PathBuf;

pub const BUNDLED: bool = cfg!(all(target_os = "windows", target_arch = "x86_64"));
pub const VERSION: &str = "5.4.0.20240606";

pub fn model(code: &str) -> Option<&'static [u8]> {
    match code {
        "fra" => Some(include_bytes!(
            "../../node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz"
        )),
        "eng" => Some(include_bytes!(
            "../../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"
        )),
        "ara" => Some(include_bytes!(
            "../../node_modules/@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz"
        )),
        _ => None,
    }
}

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
mod win {
    use super::*;
    use crate::storage::TempWorkspace;
    use flate2::read::GzDecoder;
    use std::fs::File;
    use std::io::{copy, Cursor};
    use std::sync::Mutex;

    static ENGINE: Mutex<Option<TempWorkspace>> = Mutex::new(None);
    const RUNTIME: &[u8] = include_bytes!("../resources/ocr-win-x64.zip");

    pub fn path() -> AppResult<PathBuf> {
        let mut slot = ENGINE
            .lock()
            .map_err(|_| AppError::Processing("Moteur OCR occupé.".into()))?;
        if let Some(ws) = slot.as_ref() {
            let exe = ws.child("tesseract.exe");
            if exe.is_file() {
                return Ok(exe);
            }
        }
        let ws = TempWorkspace::create(&std::env::temp_dir(), "ocr_runtime")?;
        let mut archive = zip::ZipArchive::new(Cursor::new(RUNTIME))
            .map_err(|e| AppError::Processing(e.to_string()))?;
        archive
            .extract(ws.path())
            .map_err(|e| AppError::Processing(e.to_string()))?;
        for lang in ["eng", "fra", "ara"] {
            let bytes = model(lang).ok_or_else(|| AppError::Processing("Modèle absent.".into()))?;
            let mut out = File::create(ws.child(&format!("tessdata/{lang}.traineddata")))?;
            copy(&mut GzDecoder::new(bytes), &mut out)?;
        }
        let exe = ws.child("tesseract.exe");
        *slot = Some(ws);
        Ok(exe)
    }

    pub fn cleanup() {
        if let Ok(mut slot) = ENGINE.lock() {
            slot.take();
        }
    }
}

pub fn cleanup() {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    win::cleanup();
}

pub fn executable(settings: &AppSettings) -> AppResult<PathBuf> {
    if let Some(p) = settings
        .tesseract_path
        .as_deref()
        .map(str::trim)
        .map(PathBuf::from)
        .filter(|p| p.is_absolute() && p.is_file())
    {
        return Ok(p);
    }
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        win::path()
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    crate::config::resolve_binary(None, &["tesseract"]).ok_or_else(|| AppError::MissingEngine {
        engine: "Tesseract".into(),
        install_hint: "Configurez le chemin de Tesseract dans Paramètres.".into(),
    })
}

pub fn command(settings: &AppSettings) -> AppResult<std::process::Command> {
    let exe = executable(settings)?;
    let mut cmd = std::process::Command::new(&exe);
    let bundled = settings
        .tesseract_path
        .as_deref()
        .is_none_or(|p| std::path::Path::new(p.trim()) != exe)
        && BUNDLED;
    if bundled {
        let dir = exe.parent().unwrap();
        cmd.current_dir(dir)
            .env("TESSDATA_PREFIX", dir.join("tessdata"))
            .env("PATH", dir);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    Ok(cmd)
}
