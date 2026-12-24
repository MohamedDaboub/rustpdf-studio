use lopdf::{content::Content, Document, Object, Stream};
use std::time::Duration;

#[tauri::command]
pub async fn local_http(
    port: u16,
    path: String,
    method: String,
    body: String,
) -> Result<String, String> {
    if port == 0
        || !path.starts_with('/')
        || path.starts_with("//")
        || path.contains('\\')
        || path.chars().any(char::is_control)
        || path.len() > 4096
        || body.len() > 1_000_000
    {
        return Err(
            "Indiquez un port local et un chemin commençant par /, avec un corps de 1 Mo maximum."
                .into(),
        );
    }
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("http://127.0.0.1:{port}{path}");
    let request = match method.as_str() {
        "GET" if body.is_empty() => client.get(url),
        "HEAD" if body.is_empty() => client.head(url),
        "POST" => {
            serde_json::from_str::<serde_json::Value>(&body).map_err(|e| e.to_string())?;
            client
                .post(url)
                .header("Content-Type", "application/json")
                .body(body)
        }
        _ => return Err("Choisissez POST pour envoyer du JSON, ou videz le corps.".into()),
    };
    let mut response = request
        .send()
        .await
        .map_err(|_| "Service local indisponible ou délai dépassé.")?;
    let mut text = format!("HTTP {}\n", response.status());
    for name in ["content-type", "content-length", "date", "cache-control"] {
        if let Some(value) = response.headers().get(name).and_then(|v| v.to_str().ok()) {
            text.push_str(&format!("{name}: {value}\n"));
        }
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len() + chunk.len() > 2_000_000 {
            return Err("Réponse supérieure à 2 Mo.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    text.push('\n');
    text.push_str(std::str::from_utf8(&bytes).map_err(|_| "Réponse non textuelle.")?);
    Ok(text)
}

fn clean_pdf(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut doc = Document::load_mem(data).map_err(|e| e.to_string())?;
    if doc.is_encrypted()
        || doc
            .objects
            .values()
            .any(|o| o.as_dict().is_ok_and(|d| d.has(b"ByteRange")))
    {
        return Err("Document chiffré ou signé.".into());
    }
    let mut changed = false;
    for id in doc.get_pages().values() {
        let raw = doc
            .get_page_content_with_limit(*id, 32 * 1024 * 1024)
            .map_err(|e| e.to_string())?;
        if !raw.windows(9).any(|s| s == b"Watermark") {
            continue;
        }
        let mut content = Content::decode(&raw).map_err(|e| e.to_string())?;
        let mut depth = 0usize;
        let mut skip = None;
        let mut modified = false;
        for op in &mut content.operations {
            match op.operator.as_str() {
                "BDC" | "BMC" => {
                    depth += 1;
                    if skip.is_none()
                        && op.operator == "BDC"
                        && op.operands.first().and_then(|x| x.as_name().ok()) == Some(b"Artifact")
                        && op
                            .operands
                            .get(1)
                            .and_then(|x| x.as_dict().ok())
                            .and_then(|d| d.get(b"Subtype").ok())
                            .and_then(|x| x.as_name().ok())
                            == Some(b"Watermark")
                    {
                        skip = Some(depth);
                        modified = true;
                    }
                }
                "EMC" if depth == 0 => return Err("Balises PDF déséquilibrées.".into()),
                _ => {}
            }
            let end = op.operator == "EMC";
            if skip.is_some() {
                op.operator.clear();
            }
            if end {
                if skip == Some(depth) {
                    skip = None;
                }
                depth -= 1;
            }
        }
        if !modified {
            continue;
        }
        if depth != 0 {
            return Err("Balises PDF incomplètes.".into());
        }
        content.operations.retain(|op| !op.operator.is_empty());
        let bytes = content.encode().map_err(|e| e.to_string())?;
        let stream = doc.add_object(Stream::new(Default::default(), bytes));
        doc.get_object_mut(*id)
            .and_then(Object::as_dict_mut)
            .map_err(|e| e.to_string())?
            .set("Contents", stream);
        changed = true;
    }
    if !changed {
        return Err("Aucun bloc Artifact de sous-type Watermark trouvé dans les pages.".into());
    }
    doc.prune_objects();
    doc.compress();
    let mut result = Vec::new();
    doc.save_to(&mut result).map_err(|e| e.to_string())?;
    Ok(result)
}

#[tauri::command]
pub async fn remove_pdf_artifacts(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("PDF attendu.".into());
    };
    if data.len() > 64 * 1024 * 1024 {
        return Err("PDF limité à 64 Mo.".into());
    }
    let bytes = data.clone();
    tokio::task::spawn_blocking(move || clean_pdf(&bytes).map(tauri::ipc::Response::new))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_removes_marked_watermarks() {
        use lopdf::dictionary;
        let mut doc = Document::with_version("1.5");
        let pages = doc.new_object_id();
        let data=b"/Artifact << /Subtype /Watermark >> BDC q /Span BMC BT (mark) Tj ET EMC Q EMC /Artifact BMC BT (keep) Tj ET EMC";
        let stream = doc.add_object(Stream::new(dictionary! {}, data.to_vec()));
        let page = doc.add_object(dictionary! {"Type"=>"Page","Parent"=>pages,"Contents"=>stream});
        doc.objects.insert(
            pages,
            dictionary! {"Type"=>"Pages","Kids"=>vec![page.into()],"Count"=>1}.into(),
        );
        let catalog = doc.add_object(dictionary! {"Type"=>"Catalog","Pages"=>pages});
        doc.trailer.set("Root", catalog);
        let mut input = vec![];
        doc.save_to(&mut input).unwrap();
        let result = clean_pdf(&input).unwrap();
        let output = Document::load_mem(&result).unwrap();
        let text = String::from_utf8(output.get_page_content(page)).unwrap();
        assert!(text.contains("keep") && !text.contains("mark"));
        assert!(clean_pdf(&result).is_err());
    }
    #[tokio::test]
    async fn http_local_only() {
        use std::io::{Read, Write};
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        std::thread::spawn(move || {
            let (mut client, _) = server.accept().unwrap();
            let mut buf = [0; 1024];
            client.read(&mut buf).unwrap();
            client
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 3\r\n\r\noui")
                .unwrap();
        });
        assert!(local_http(port, "/".into(), "GET".into(), String::new())
            .await
            .unwrap()
            .ends_with("oui"));
        assert!(
            local_http(port, "//example.org".into(), "GET".into(), String::new())
                .await
                .is_err()
        );
    }
}
