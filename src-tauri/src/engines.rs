use crate::storage::TempWorkspace;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::File;
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex};

#[derive(serde::Deserialize)]
struct Pack {
    version: String,
    sha256: String,
    sizes: Vec<u64>,
    #[serde(skip)]
    workspace: Mutex<Option<TempWorkspace>>,
}

static PACKS: LazyLock<HashMap<String, Pack>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../resources/engines.json")).expect("engine index")
});

fn location(names: &[&str]) -> Option<(&'static str, &'static str)> {
    if !cfg!(all(windows, target_arch = "x86_64")) {
        return None;
    }
    names.iter().find_map(|name| {
        Some(match *name {
            "ffmpeg" => ("ffmpeg", "ffmpeg.exe"),
            "ffprobe" => ("ffmpeg", "ffprobe.exe"),
            "soffice" | "libreoffice" => ("office", "program/soffice.exe"),
            "gs" | "gswin64c" => ("gs", "bin/gswin64c.exe"),
            "pdflatex" => ("tinytex", "bin/windows/pdflatex.exe"),
            "xelatex" => ("tinytex", "bin/windows/xelatex.exe"),
            "tectonic" => ("latex", "tectonic.exe"),
            _ => return None,
        })
    })
}

fn folder() -> Option<PathBuf> {
    if cfg!(debug_assertions) {
        return Some(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/engines"));
    }
    Some(std::env::current_exe().ok()?.parent()?.join("engines"))
}

impl Pack {
    fn parts(&self, id: &str) -> Option<Vec<PathBuf>> {
        let root = folder()?;
        self.sizes
            .iter()
            .enumerate()
            .map(|(i, size)| {
                let path = root.join(format!("{id}-{}.{i:03}", &self.sha256[..16]));
                (path.metadata().ok()?.len() == *size).then_some(path)
            })
            .collect()
    }

    fn unpack(&self, paths: Vec<PathBuf>, exe: &str) -> io::Result<PathBuf> {
        let mut slot = self
            .workspace
            .lock()
            .map_err(|_| io::Error::other("Moteur occupé"))?;
        if let Some(ws) = slot.as_ref() {
            if ws.child(exe).is_file() {
                return Ok(ws.child(exe));
            }
        }
        let ws = TempWorkspace::create(&std::env::temp_dir(), "engine")
            .map_err(|e| io::Error::other(e.to_string()))?;
        let path = ws.child("runtime.zip");
        let mut output = File::create(&path)?;
        let mut digest = Sha256::new();
        let mut buffer = vec![0; 1024 * 1024];
        for part in paths {
            let mut input = File::open(part)?;
            loop {
                let n = input.read(&mut buffer)?;
                if n == 0 {
                    break;
                }
                digest.update(&buffer[..n]);
                output.write_all(&buffer[..n])?;
            }
        }
        drop(output);
        if format!("{:x}", digest.finalize()) != self.sha256 {
            return Err(io::Error::other("Archive moteur corrompue"));
        }
        zip::ZipArchive::new(File::open(&path)?)?.extract(ws.path())?;
        std::fs::remove_file(path)?;
        let binary = ws.child(exe);
        if !binary.is_file() {
            return Err(io::Error::other("Exécutable manquant"));
        }
        *slot = Some(ws);
        Ok(binary)
    }
}

pub fn version(names: &[&str]) -> Option<&'static str> {
    let (id, _) = location(names)?;
    let pack = PACKS.get(id)?;
    pack.parts(id)?;
    Some(&pack.version)
}

pub fn resolve(names: &[&str]) -> Option<PathBuf> {
    let (id, exe) = location(names)?;
    let pack = PACKS.get(id)?;
    pack.unpack(pack.parts(id)?, exe)
        .map_err(|e| eprintln!("{id}: {e}"))
        .ok()
}

pub fn cleanup() {
    for pack in PACKS.values() {
        if let Ok(mut slot) = pack.workspace.lock() {
            slot.take();
        }
    }
}

#[cfg(all(test, windows, target_arch = "x86_64"))]
#[test]
#[ignore = "Extracts the full offline Windows distribution"]
fn offline_windows_engines() {
    use crate::{
        config::AppSettings,
        database::Database,
        modules::{latex, office},
        storage::AssetStore,
    };
    let ws = TempWorkspace::create(&std::env::temp_dir(), "test_pack").unwrap();
    let settings = AppSettings::default_with_dirs(ws.path());
    for name in [
        "ffmpeg", "ffprobe", "gs", "tectonic", "soffice", "pdflatex", "xelatex",
    ] {
        let path = resolve(&[name]).expect(name);
        assert!(path.starts_with(std::env::temp_dir()));
        assert_eq!(
            crate::config::resolve_binary(None, &[name]),
            Some(path.clone())
        );
        if name.starts_with("ff") {
            assert!(std::process::Command::new(path)
                .env("PATH", "")
                .arg("-version")
                .output()
                .unwrap()
                .status
                .success());
        }
    }
    let db = Database::open_in_memory().unwrap();
    let assets = AssetStore::new(ws.path()).unwrap();
    for engine in ["auto", "pdflatex", "xelatex"] {
        let pdf = ws.child(&format!("{engine}.pdf"));
        let tex = latex::compile_latex(
            r"\documentclass{article}\usepackage[french]{babel}\begin{document}Résumé local\end{document}",
            &pdf, engine, None, &settings, &db, &assets
        ).unwrap();
        assert!(tex.success, "{engine}: {}", tex.log);
        assert_eq!(lopdf::Document::load(pdf).unwrap().get_pages().len(), 1);
    }
    std::fs::write(ws.child("exemple.txt"), "Test de conversion locale").unwrap();
    office::convert_via_libreoffice(
        &ws.child("exemple.txt"),
        &ws.child("doc.pdf"),
        "pdf",
        &settings,
    )
    .unwrap();
    office::pdf_to_pdfa_gs(&ws.child("doc.pdf"), &ws.child("archive.pdf"), &settings).unwrap();
    for file in ["doc.pdf", "archive.pdf"] {
        assert_eq!(
            lopdf::Document::load(ws.child(file))
                .unwrap()
                .get_pages()
                .len(),
            1
        );
    }
    cleanup();
}
