import sys, time, threading, http.server, functools, base64
from playwright.sync_api import sync_playwright
import shutil, tempfile, os
site0, photo, out = sys.argv[1:4]
site = tempfile.mkdtemp(); shutil.copytree(site0, site, dirs_exist_ok=True); shutil.copy(os.path.join(os.path.dirname(__file__), "voz.wav"), site + "/_t.wav")
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site)
h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    p = b.new_page(); p.on("pageerror", lambda e: print("PAGEERROR", e))
    p.add_init_script("window.NEXUS_TEST={tts:async t=>(await fetch('/_t.wav')).arrayBuffer()}")
    p.goto(f"http://127.0.0.1:{port}/")
    p.set_input_files("#photo", photo)
    p.fill("#say", "Olá! Hoje eu vim mostrar a nossa nova coleção. Ela é feita para você. Venha conhecer! "+" ".join(["Mais uma frase de teste número %d com várias palavras para encher a seção."%i for i in range(6)]))
    p.fill("#scene", "de blazer azul, zoom no rosto")
    t0 = time.time(); p.click("#go")
    p.wait_for_selector("#out:not([hidden])", timeout=90000)
    print("status:", p.text_content("#status"), "| erro:", p.text_content("#err"), "| tempo:", round(time.time()-t0,1))
    print("tipo:", p.evaluate("window.__lastBlobType"))
    d = p.evaluate("async()=>{const b=await (await fetch(document.getElementById('vid').src)).blob();const r=new FileReader();return await new Promise(o=>{r.onload=()=>o(r.result.split(',')[1]);r.readAsDataURL(b)})}")
    open(out, "wb").write(base64.b64decode(d)); b.close()
