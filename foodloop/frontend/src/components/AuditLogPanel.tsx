import React, { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { apiRequest } from "../api/client";

interface AuditEntry {
  id: number;
  actor_user_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, any>;
  created_at: string;
}

export const AuditLogPanel: React.FC = () => {
  const [logs, setLogs] = useState<AuditEntry[]>([]);

  useEffect(() => {
    void apiRequest<{ audit_logs: AuditEntry[] }>("/admin/audit-logs").then((res) =>
      setLogs(res.audit_logs.slice(0, 15))
    );
  }, []);

  return (
    <div className="bg-white border border-cream-200 rounded-xl overflow-hidden mt-6">
      <div className="px-5 py-4 border-b border-cream-200 flex items-center gap-2">
        <ScrollText className="w-4 h-4 text-forest-800" />
        <h2 className="font-semibold text-forest-900">Recent Audit Logs</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-cream-50 text-stone-600 uppercase">
            <tr>
              <th className="px-5 py-2.5">Timestamp</th>
              <th className="px-5 py-2.5">Action</th>
              <th className="px-5 py-2.5">Entity</th>
              <th className="px-5 py-2.5">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream-200">
            {logs.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-stone-500">
                  No audit events recorded yet.
                </td>
              </tr>
            )}
            {logs.map((entry) => (
              <tr key={entry.id}>
                <td className="px-5 py-2.5 tabular-nums text-stone-600">
                  {new Date(entry.created_at).toLocaleString()}
                </td>
                <td className="px-5 py-2.5 font-mono text-forest-900">{entry.action}</td>
                <td className="px-5 py-2.5 text-stone-600">
                  {entry.entity_type}
                  {entry.entity_id ? ` #${entry.entity_id}` : ""}
                </td>
                <td className="px-5 py-2.5 text-stone-600">
                  {entry.actor_user_id ? `User #${entry.actor_user_id}` : "System"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
