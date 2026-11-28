// React (Vite, CRA, etc.). Copy dist/react/index.js and dist/fdl-widgets.css into your project (or add the package from the ZIP).
import { FinancialTool } from "fdl-widgets/react";
import "fdl-widgets/fdl-widgets.css";

export default function App() {
  return <FinancialTool toolId="prepay-or-invest" theme="light" layout="full" />;
}
