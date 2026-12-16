import { ArrowRight, CircleHelp } from "lucide-react";

type WorkspacePageProps = {
  title: string;
  onNavigate: (page: string) => void;
};

const pageCopy: Record<string, string> = {
  "Sales History": "Historical sales data is not connected in this prototype.",
  Recommendations: "Recommendations require connected inventory and sales data.",
  "Waste Reports": "Waste reports require connected store data.",
  "Model Metrics": "Model accuracy metrics are not exposed by the prediction API.",
  Settings: "Workspace settings are not available in this prototype.",
  "Help & Support": "Use the project documentation to configure and run the prediction services.",
  Login: "Authentication is not connected in this prototype.",
};

export default function WorkspacePage({ title, onNavigate }: WorkspacePageProps) {
  const description = pageCopy[title] ?? "This section is not connected in this prototype.";

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div className="breadcrumbs"><button onClick={() => onNavigate("Home")}>Home</button><span>/</span><span>{title}</span></div>
        <div className="workspace-title-row">
          <div><p className="eyebrow">WASTEWISE-AI PROTOTYPE</p><h1>{title}</h1><p className="workspace-intro">{description}</p></div>
        </div>
      </div>
      <section className="workspace-panel" aria-labelledby="workspace-state-title">
        <span className="workspace-state-icon"><CircleHelp size={22} /></span>
        <div>
          <h2 id="workspace-state-title">No live data available</h2>
          <p>{description}</p>
          <button className="text-button" onClick={() => onNavigate(title === "Model Metrics" ? "Home" : "Demand Forecast")}>
            {title === "Model Metrics" ? "View backend status" : "Try a model prediction"} <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
