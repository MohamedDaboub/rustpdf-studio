fn main() {
    println!("cargo:rerun-if-changed=tauri.windows.conf.json");
    println!("cargo:rerun-if-changed=resources/engines.json");
    tauri_build::build()
}
