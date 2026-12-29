import { IonApp, setupIonicReact } from "@ionic/react";
import { MapDemo } from "./MapDemo";

setupIonicReact({ mode: "ios" });

// The map fills the window itself (demo.css: position fixed), so it never waits on page layout.
export function App() {
  return (
    <IonApp>
      <MapDemo />
    </IonApp>
  );
}
