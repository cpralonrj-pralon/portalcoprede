'use client';

import React, { useState } from 'react';
import { LogAuditoria } from '@/types/database';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { formatDateTime } from '@/lib/utils';
import { Search, ShieldAlert, History } from 'lucide-react';

interface AuditoriaViewerProps {
  initialLogs: LogAuditoria[];
}

export function AuditoriaViewer({ initialLogs }: AuditoriaViewerProps) {
  const [logs] = useState<LogAuditoria[]>(initialLogs);
  const [search, setSearch] = useState('');

  const filteredLogs = logs.filter((l) => {
    if (!search) return true;
    const q = search.toLowerCase();
    const matchUser = l.usuario?.nome_completo.toLowerCase().includes(q);
    const matchEmail = l.usuario?.email.toLowerCase().includes(q);
    const matchAction = l.acao.toLowerCase().includes(q);
    return matchUser || matchEmail || matchAction;
  });

  return (
    <div className="space-y-4">
      <Card className="p-4 border-[#D0D5DD]">
        <Input
          placeholder="Pesquisar registros de auditoria por usuário ou ação realizada..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leftAddon={<Search className="w-4 h-4 text-gray-400" />}
        />
      </Card>

      <Card className="border-[#D0D5DD] overflow-hidden p-0">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[10px]">
            <tr>
              <th className="px-4 py-3 text-left">Data/Hora</th>
              <th className="px-4 py-3 text-left">Usuário</th>
              <th className="px-4 py-3 text-left">Ação</th>
              <th className="px-4 py-3 text-left">Detalhes Técnicos</th>
              <th className="px-4 py-3 text-left">IP de Origem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-700 bg-white">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  Nenhum registro de auditoria encontrado.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-gray-500">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-gray-900 block">
                      {log.usuario?.nome_completo || 'Sistema / Anon'}
                    </span>
                    <span className="text-[10px] text-gray-400">{log.usuario?.email}</span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-gray-800">{log.acao}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-gray-600 max-w-sm truncate">
                    {log.detalhes ? JSON.stringify(log.detalhes) : '-'}
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-400 text-[11px]">
                    {log.ip || '127.0.0.1'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
