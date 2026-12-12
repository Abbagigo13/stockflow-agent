import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Terminal,
  XCircle,
} from "lucide-react";

export default function AgentToolTrace({
  toolTrace = [],
  durationMs,
  model,
  toolCallCount,
  defaultExpanded = false,
}) {
  const [open, setOpen] = useState(defaultExpanded);
  const [expandedRows, setExpandedRows] = useState({});

  if (!Array.isArray(toolTrace) || toolTrace.length === 0) {
    return null;
  }

  const count = toolCallCount ?? toolTrace.length;

  function toggleRow(index) {
    setExpandedRows((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  }

  return (
    <div className="agent-trace">
      <button
        type="button"
        className="agent-trace-header"
        onClick={() => setOpen((prev) => !prev)}
      >
        <div className="agent-trace-title">
          <Terminal size={14} />
          <span>AGENT TOOL TRACE</span>
          <span className="agent-trace-count">
            {count} {count === 1 ? "tool call" : "tool calls"}
          </span>
        </div>

        <div className="agent-trace-meta">
          {durationMs != null && (
            <span className="agent-trace-stat">
              <Clock size={12} />
              {(durationMs / 1000).toFixed(2)}s
            </span>
          )}
          {model && <span className="agent-trace-model">{model}</span>}
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </div>
      </button>

      {open && (
        <div className="agent-trace-list">
          {toolTrace.map((item, idx) => {
            const isRowOpen = Boolean(expandedRows[idx]);
            const isError = item.status === "error";

            return (
              <div
                key={`${item.step}-${item.tool}-${idx}`}
                className={`agent-trace-item ${isError ? "is-error" : ""}`}
              >
                <div className="agent-trace-row-top">
                  <div className="agent-trace-tool">
                    {isError ? (
                      <XCircle size={13} className="trace-err-icon" />
                    ) : (
                      <CheckCircle2 size={13} className="trace-ok-icon" />
                    )}
                    <span className="trace-step-num">#{item.step}</span>
                    <strong>{item.tool}</strong>
                  </div>

                  <div className="agent-trace-row-right">
                    <span className="trace-latency">{item.durationMs ?? 0}ms</span>
                    <button
                      type="button"
                      className="trace-payload-btn"
                      onClick={() => toggleRow(idx)}
                    >
                      {isRowOpen ? "Hide payload" : "View payload"}
                    </button>
                  </div>
                </div>

                <div className="agent-trace-endpoint">
                  <code>{item.endpoint}</code>
                </div>

                {item.summary && (
                  <p className="agent-trace-summary">{item.summary}</p>
                )}

                {isRowOpen && (
                  <div className="agent-trace-payload">
                    <div>
                      <span className="trace-sublabel">ARGUMENTS</span>
                      <pre>{JSON.stringify(item.args || {}, null, 2)}</pre>
                    </div>
                    <div>
                      <span className="trace-sublabel">LIVE GROUNDED RESULT</span>
                      <pre>{JSON.stringify(item.data || {}, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
