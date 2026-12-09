fn main() {
    println!("cargo:rerun-if-env-changed=XRAY_MINIMAX_EDGE_URL");
    println!("cargo:rerun-if-env-changed=XRAY_MINIMAX_EDGE_TOKEN");
    tauri_build::build()
}
