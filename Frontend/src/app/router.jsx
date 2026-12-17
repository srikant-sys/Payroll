import { createBrowserRouter } from "react-router-dom";
import ProtectedRoutes from "./components/ProtectedRoutes";

// Screens are addressed as /:key (see app/routeComponents.js); ProtectedRoutes
// handles the login gate and hands every screen to AppLayout.
export const router = createBrowserRouter([
  { path: "*", element: <ProtectedRoutes /> },
]);
