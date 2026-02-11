# webxr-gpu
WebXR with WebGPU Spielereien

Zum Ausprobieren kann das Projekt in VS Code geöffnet werden.
Mittels `yarn` sollten die dependencies installiert werden, anschließend kann das Projekt
in VS Code mit `F5` gestartet werden (`Ausführen & Debuggen`, `Debug SPA (Arbeitsbereich)`)

Das Projekt läuft aktuell nur unter Chrome, da FireFox WebGPU mit WebXR noch nicht unterstützt. Selbst in Chrome sind mindestens 2 Flags nötig:
- [WebXR WebGPU Binding](chrome://flags/#webxr-webgpu-binding)
- [WebXR Projection Layers](chrome://flags/#webxr-projection-layers)

Anschlißend muss das VR Headset mit dem PC verbunden sein, zum Beispiel über `Meta Horizon Link` - `Air Link` oder `SteamVR`.

Am einfachsten ist es im Headset den PC Desktop mittels Ait Link zu öffnen, den Remote Desktop anzuzeigen und dann dort im Browser den Launcher-Button zu klicken.
