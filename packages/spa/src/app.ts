import Application from "@afegmdg/xr-engine/core/application";
import { assertNever, delay } from "@afegmdg/xr-engine/core/utils";

import InitializeOptions from "@afegmdg/xr-engine/models/initializeOptions";
import XRState, { StateChangeCallback } from "@afegmdg/xr-engine/models/xrState";

// import RendererApi from "@afegmdg/xr-engine/renderer/api";

import MainMenuLayer from "./layers/mainMenu";

console.clear();

const app = new class extends Application {
  #mainMenuLayer!: MainMenuLayer;

  async initialize(options: InitializeOptions): Promise<StateChangeCallback> {
    const appDiv = document.getElementById("app");
    if (!appDiv || !(appDiv instanceof HTMLDivElement)) {
      throw new Error("App div not found");
    }

    // clean up app div
    while (appDiv.firstChild) {
      appDiv.removeChild(appDiv.firstChild);
    }

    // Erstelle einen Button, welchen der User klicken muss.
    const button = document.createElement("button");
    button.id = "start-button";

    button.addEventListener("click", () => {
      const currentState = this.xrState;
      switch (currentState) {
        case "ready":
          options.onUserStart();
          break;
        case "running":
          options.onUserStop?.();
          break;
        default:
          throw new Error(`Start/Stop-Button clicked in invalid state: ${currentState}`);
      }
    });

    appDiv.appendChild(button);

    const onStateChange = (state: XRState) => {
      switch (state) {
        case "loading":
          button.textContent = "Loading...";
          button.disabled = true;
          break;
        case "ready":
          button.textContent = "Enter VR";
          button.disabled = false;
          break;
        case "enterXR":
          button.textContent = "Entering VR...";
          button.disabled = true;
          break;
        case "running":
          button.textContent = "Stop VR";
          button.disabled = false;
          break;
        case "error":
          button.textContent = "Error occurred";
          button.disabled = true;
          break;
        default:
          assertNever(state);
      }
    };

    // Setze den initialen Zustand des Start/Stop-Buttons.
    onStateChange(this.xrState);
    await delay(0); // RequestAnimationFrame abwarten, damit der Button korrekt im DOM gerendert wird.

    // Erstelle den MainMenuLayer und füge ihn der Anwendung hinzu.
    this.#mainMenuLayer = new MainMenuLayer(options.rendererApi);
    await this.layerStack.pushLayer(this.#mainMenuLayer);

    // Gebe den Eventhandler an die Bibliothek weiter.
    return onStateChange;
  }

  handleError(error: Error): boolean {
    console.error("Critical error occurred:", error);
    // TODO: distinguish between critical and non-critical errors

    const appDiv = document.getElementById("app");
    if (!appDiv || !(appDiv instanceof HTMLDivElement)) {
      // if we can't access the app div, stop the application
      return true;
    }

    // show error message to user
    const dialog = document.createElement("dialog");
    const title = document.createElement("h2");
    const message1 = document.createElement("p");
    const message2 = document.createElement("p");
    const actionsDiv = document.createElement("div");
    const reloadButton = document.createElement("button");

    title.textContent = "A Critical Error Occurred";
    message1.textContent = "The application has encountered a critical error and needs to stop.";
    message2.textContent = `Error details: ${error.message}`;
    actionsDiv.className = "actions";
    reloadButton.textContent = "Reload Application";

    actionsDiv.appendChild(reloadButton);

    dialog.appendChild(title);
    dialog.appendChild(message1);
    dialog.appendChild(message2);
    dialog.appendChild(actionsDiv);

    reloadButton.onclick = () => {
      dialog.close();
      window.location.reload();
    };

    appDiv.appendChild(dialog);
    dialog.showModal();

    // stop the application on critical error
    return true;
  }
}();

await app.run();
