import { CheckCircle2, Loader2, Radio, XCircle } from "lucide-react";

export default function AgentLiveStream({
  status = "",
  steps = [],
  title = "LIVE COINGECKO & JUPITER TOOL EXECUTION",
}) {
  if (!status && (!Array.isArray(steps) || steps.length === 0)) {
    return null;
  }

  return (
    <div className="agent-live-stream">
      <div className="agent-live-stream-head">
        <div className="agent-live-stream-title">
          <Radio size={14} className="live-pulse-icon" />
          <span>{title}</span>
        </div>
        {status && <span className="agent-live-stream-status">{status}</span>}
      </div>

      {Array.isArray(steps) && steps.length > 0 && (
        <div className="agent-live-stream-list">
          {steps.map((item, idx) => (
            <div
              key={`${item.id || item.tool}-${idx}`}
              className={`agent-live-step state-${item.state || "running"}`}
            >
              <div className="agent-live-step-icon">
                {item.state === "ok" ? (
                  <CheckCircle2 size={13} className="trace-ok-icon" />
                ) : item.state === "error" ? (
                  <XCircle size={13} className="trace-err-icon" />
                ) : (
                  <Loader2 size={13} className="spin trace-ok-icon" />
                )}
              </div>

              <div className="agent-live-step-body">
                <div className="agent-live-step-top">
                  <strong>{item.tool}</strong>
                  {item.args && Object.keys(item.args).length > 0 && (
                    <code>{JSON.stringify(item.args)}</code>
                  )}
                  {item.durationMs != null && (
                    <span className="trace-latency">{item.durationMs}ms</span>
                  )}
                </div>

                {item.summary ? (
                  <p className="agent-live-step-sub">{item.summary}</p>
                ) : (
                  <p className="agent-live-step-sub">
                    Calling live endpoint...
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
