import { RouterProvider } from "react-router-dom";

import { router } from "./app/router";
import { AppProvider } from "./app/providers/StoreProvider";

function App() {
  return (
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>
  );
}

export default App;
