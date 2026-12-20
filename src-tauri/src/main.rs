#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    xray_by_looplet_lib::run()
}

#[cfg(test)]
mod tests {
    use std::{env, fs};
    use serde_json::json;
    use xray_by_looplet_lib::{claude, gemini_oauth, mcp_http};

    #[test]
    fn claude_turn_rejects_unbounded_images_and_invalid_mimes() {
        let mut t = claude::ClaudeTurn {
            request_id: "req-1".into(),
            prompt: "Analyse plan".into(),
            images: vec![],
            timeout_ms: 30_000,
            web_search: false,
        };
        assert!(claude::validate_turn_payload(&t).is_ok());

        t.images = (0..9)
            .map(|_| claude::ClaudeImage {
                mime_type: "image/png".into(),
                data: "AAAA".into(),
            })
            .collect();
        assert!(claude::validate_turn_payload(&t).is_err());

        t.images = vec![claude::ClaudeImage {
            mime_type: "application/pdf".into(),
            data: "AAAA".into(),
        }];
        assert!(claude::validate_turn_payload(&t).is_err());

        t.images = vec![claude::ClaudeImage {
            mime_type: "image/png".into(),
            data: "A".repeat(claude::MAX_IMAGE_BYTES + 1),
        }];
        assert!(claude::validate_turn_payload(&t).is_err());
    }

    #[test]
    fn claude_npm_shim_resolves_directly_and_blocks_traversal() {
        let base = env::temp_dir().join(format!("xray-bin-claude-shim-{}", std::process::id()));
        let pkg = base.join("node_modules").join("demo");
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&pkg).unwrap();
        let entry = pkg.join("cli.js");
        fs::write(&entry, "console.log('ok');").unwrap();
        let node = base.join(if cfg!(windows) { "node.exe" } else { "node" });
        fs::write(&node, "").unwrap();

        let good = base.join("claude.cmd");
        fs::write(
            &good,
            "@ECHO off\r\n\"%dp0%\\node.exe\" \"%dp0%\\node_modules\\demo\\cli.js\" %*\r\n",
        )
        .unwrap();
        let resolved = claude::resolve_npm_cmd_shim(&good).expect("good shim must resolve");
        assert_eq!(resolved.0, node);
        assert_eq!(resolved.1, fs::canonicalize(&entry).unwrap());

        let evil = base.join("evil.cmd");
        fs::write(
            &evil,
            "@ECHO off\r\n\"%dp0%\\node.exe\" \"%dp0%\\..\\outside.js\" %*\r\n",
        )
        .unwrap();
        assert!(claude::resolve_npm_cmd_shim(&evil).is_none());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn gemini_oauth_validation_marker_json_and_shim() {
        let mut t = gemini_oauth::GeminiOAuthTurn {
            request_id: "g-1".into(),
            prompt: "Audit".into(),
            images: vec![],
            timeout_ms: 30_000,
            web_search: false,
        };
        assert!(gemini_oauth::validate_turn_payload(&t).is_ok());
        t.images = vec![gemini_oauth::GeminiOAuthImage {
            mime_type: "image/svg+xml".into(),
            data: "AAAA".into(),
        }];
        assert!(gemini_oauth::validate_turn_payload(&t).is_err());

        let base = env::temp_dir().join(format!("xray-bin-gemini-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let marker = base.join("gemini-oauth-disconnected");
        assert!(!gemini_oauth::is_xray_disconnected_at(Some(&marker)));
        gemini_oauth::set_xray_disconnected_at(Some(&marker), true);
        assert!(gemini_oauth::is_xray_disconnected_at(Some(&marker)));
        gemini_oauth::set_xray_disconnected_at(Some(&marker), false);
        assert!(!gemini_oauth::is_xray_disconnected_at(Some(&marker)));

        let env_json = r#"{"response":"```json\n{\"kind\":\"tool\",\"tool\":\"read_project_context\",\"arguments\":\"{}\"}\n```"}"#;
        let parsed = gemini_oauth::extract_json_payload(env_json).expect("must extract JSON");
        assert!(parsed.contains("read_project_context"));

        let dist = base.join("node_modules").join("@google").join("gemini-cli").join("dist");
        fs::create_dir_all(&dist).unwrap();
        let entry = dist.join("index.js");
        fs::write(&entry, "export {};").unwrap();
        let node = base.join(if cfg!(windows) { "node.exe" } else { "node" });
        fs::write(&node, "").unwrap();
        let shim = base.join("gemini.cmd");
        fs::write(
            &shim,
            "@ECHO off\r\n\"%dp0%\\node.exe\" \"%dp0%\\node_modules\\@google\\gemini-cli\\dist\\index.js\" %*\r\n",
        )
        .unwrap();
        let resolved = gemini_oauth::resolve_npm_cmd_shim(&shim).expect("gemini shim must resolve");
        assert_eq!(resolved.0, node);
        assert_eq!(resolved.1, fs::canonicalize(&entry).unwrap());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn mcp_http_loopback_allowlist_and_fail_closed_read_only_rpc() {
        assert!(mcp_http::is_allowed_loopback_host(Some("127.0.0.1:47821"), 47821));
        assert!(mcp_http::is_allowed_loopback_host(Some("localhost:47821"), 47821));
        assert!(mcp_http::is_allowed_loopback_host(Some("[::1]:47821"), 47821));
        assert!(!mcp_http::is_allowed_loopback_host(None, 47821));
        assert!(!mcp_http::is_allowed_loopback_host(Some("attacker.evil:47821"), 47821));
        assert!(!mcp_http::is_allowed_loopback_host(Some("127.0.0.1.evil.com:47821"), 47821));

        let state = mcp_http::McpHttpState::default();
        assert_eq!(state.snapshot().grant_level, "read");
        let list = mcp_http::handle_mcp_rpc(
            r#"{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}"#,
            &state,
        );
        let tools = list["result"]["tools"].as_array().unwrap();
        assert!(tools.iter().all(|t| t["annotations"]["readOnlyHint"] == json!(true)));

        let blocked = mcp_http::handle_mcp_rpc(
            r#"{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"generate_parametric_tower","arguments":{}}}"#,
            &state,
        );
        assert_eq!(blocked["result"]["isError"], json!(true));
        assert!(blocked["result"]["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("GRANT_LEVEL_READ_ONLY"));
    }
}
