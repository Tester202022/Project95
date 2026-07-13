import React, { useState, useRef } from 'react';
import { 
  Database, 
  DownloadCloud, 
  UploadCloud, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  Loader2, 
  FileJson, 
  RefreshCw, 
  Info,
  ShieldAlert,
  ChevronDown,
  Trash2
} from 'lucide-react';
// Lista das 24 coleções principais do sistema SouPlastic
const COLLECTIONS_TO_BACKUP = [
  { id: 'stock', label: 'Estoque de Materiais' },
  { id: 'clients', label: 'Clientes' },
  { id: 'products', label: 'Produtos' },
  { id: 'labels', label: 'Etiquetas de Lote' },
  { id: 'orders', label: 'Pedidos' },
  { id: 'finance', label: 'Lançamentos Financeiros' },
  { id: 'production', label: 'Ordens de Produção (OP)' },
  { id: 'users', label: 'Usuários' },
  { id: 'system_logs', label: 'Logs de Auditoria' },
  { id: 'daily_production', label: 'Produção Diária' },
  { id: 'quotes', label: 'Orçamentos' },
  { id: 'delivery_notes', label: 'Notas de Entrega' },
  { id: 'reminders', label: 'Lembretes' },
  { id: 'costs', label: 'Custos Operacionais' },
  { id: 'production_logs', label: 'Logs detalhados de Produção' },
  { id: 'boletos', label: 'Histórico de Boletos' },
  { id: 'invoices', label: 'Histórico de Notas Fiscais (NF-e)' },
  { id: 'payments', label: 'Pagamentos Recebidos' },
  { id: 'pricing_groups', label: 'Grupos de Precificação' },
  { id: 'profiles', label: 'Perfis de Usuários' },
  { id: 'activities', label: 'Histórico de Atividades por Perfil' },
  { id: 'connections', label: 'Ligações de Sócios/Telefones' },
  { id: 'stock_lot_codes', label: 'QR Codes de Estoque' },
  { id: 'recycle_bin', label: 'Estoque Lixeira' }
];

// Documentos individuais de configuração na coleção "settings"
const SETTINGS_DOCUMENTS = [
  'reminders',
  'email',
  'operation',
  'connections_data'
];

interface BackupData {
  backupVersion: number;
  exportedAt: string;
  system: string;
  collections: Record<string, any[]>;
  settings: Record<string, any>;
}

interface BackupManagerProps {
  notify: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
}

export const BackupManager: React.FC<BackupManagerProps> = ({ notify }) => {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [parsedBackup, setParsedBackup] = useState<BackupData | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'clear'>('merge'); // 'merge' ou 'clear' (limpar antes de salvar)
  const [showConfirmationModel, setShowConfirmationModel] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Executa o Backup Completo do Sistema
  const handleExportBackup = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportProgress('Iniciando exportação...');
    
    try {
      const backup: BackupData = {
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        system: 'SouPlastic ERP',
        collections: {},
        settings: {}
      };

      // Exporta as coleções principais
      for (const coll of COLLECTIONS_TO_BACKUP) {
        setExportProgress(`Lendo coleção: ${coll.label}...`);
        try {
          let docsList: any[] = [];
          const res = await fetch(`/api/${coll.id}`);
          if (res.ok) {
            const localData = await res.json();
            if (Array.isArray(localData)) {
              docsList = localData.map((item: any) => ({
                _id: item.id,
                ...item
              }));
            }
          } else {
            throw new Error(`Não foi possível ler ${coll.label} do servidor local`);
          }
          backup.collections[coll.id] = docsList;
        } catch (collectionErr: any) {
          console.error(`Erro ao ler coleção "${coll.id}":`, collectionErr);
          throw new Error(`Erro ao ler tabela "${coll.label}" (${coll.id}): ${collectionErr.message || collectionErr}`);
        }
      }

      // Exporta os documentos de configurações individuais
      setExportProgress('Lendo configurações globais do sistema...');
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const localSettings = await res.json();
          if (Array.isArray(localSettings)) {
            localSettings.forEach((setting: any) => {
              if (SETTINGS_DOCUMENTS.includes(setting.id)) {
                const { id, ...settingData } = setting;
                backup.settings[setting.id] = settingData;
              }
            });
          }
        }
      } catch (settingsErr: any) {
        console.error('Erro ao ler coleção "settings":', settingsErr);
        throw new Error(`Erro ao ler tabela "Configurações" (settings): ${settingsErr.message || settingsErr}`);
      }

      // Transforma tudo em JSON formatado e gera o arquivo para download
      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_completo_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(url);
      setExportProgress('');
      notify('Backup do banco de dados gerado e baixado com sucesso!', 'success');
    } catch (err: any) {
      console.error('Erro na exportação do Backup: ', err);
      notify(`Falha ao gerar o backup: ${err.message || err}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // 2. Lê e valida o arquivo JSON de Backup selecionado pelo usuário
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    const reader = new FileReader();
    
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        
        if (!parsed || parsed.system !== 'SouPlastic ERP' || !parsed.collections) {
          notify('Arquivo de backup inválido. Por favor envie um arquivo gerado por este sistema.', 'error');
          if (fileInputRef.current) fileInputRef.current.value = '';
          return;
        }
        
        setParsedBackup(parsed);
        notify('Backup carregado e validado com sucesso! Confira o resumo abaixo para prosseguir.', 'success');
      } catch (err) {
        notify('Erro ao analisar o JSON do arquivo. Verifique se o arquivo não está corrompido.', 'error');
      }
    };
    
    reader.readAsText(file);
  };

  // 3. Executa a restauração (Update ou Clear + Insert) de todos os dados
  const handleRestoreBackup = async () => {
    if (!parsedBackup) return;
    setIsImporting(true);
    setShowConfirmationModel(false);
    
    try {
      // Processa cada coleção que está presente no backup
      for (const collKey of Object.keys(parsedBackup.collections)) {
        const items = parsedBackup.collections[collKey] || [];
        setImportProgress(`Restaurando: ${collKey} (${items.length} itens)...`);
        
        const cleanItems = items.map((item: any) => {
          const { _id, ...cleanData } = item;
          return { ...cleanData, id: _id };
        });

        const res = await fetch(`/api/${collKey}/restore`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            overwrite: restoreMode === 'clear',
            [collKey]: cleanItems
          })
        });

        if (!res.ok) {
          throw new Error(`Erro ao restaurar a coleção ${collKey} local no servidor`);
        }
      }

      // Restaura as configurações da coleção "settings"
      if (parsedBackup.settings) {
        setImportProgress('Restaurando configurações do sistema...');
        const settingsItems = Object.entries(parsedBackup.settings).map(([id, val]: [string, any]) => ({
          ...val,
          id
        }));

        const res = await fetch("/api/settings/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            overwrite: true,
            settings: settingsItems
          })
        });

        if (!res.ok) {
          throw new Error("Erro ao restaurar configurações locais no servidor");
        }
      }

      setImportProgress('');
      setParsedBackup(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      
      notify('Dados do sistema restaurados com sucesso absoluto! A página será recarregada para aplicar.', 'success');
      
      // Força recarregamento em 2.5s para aplicar local state
      setTimeout(() => {
        window.location.reload();
      }, 2500);
    } catch (err: any) {
      console.error('Erro na restauração do backup:', err);
      notify(`Erro durante a restauração: ${err.message || err}`, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div id="backup-manager-container" className="bg-white rounded-[40px] border border-slate-100 p-6 md:p-8 shadow-sm space-y-8 select-none">
      
      {/* Cabeçalho */}
      <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
        <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
          <Database size={24} />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-800 uppercase tracking-tighter leading-tight">Backup & Restauração</h2>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-0.5">Gestão de salvar e restaurar banco de dados completo</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Seção de Exportação (Gerar arquivo) */}
        <div className="bg-slate-50/50 p-6 sm:p-8 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <DownloadCloud size={18} className="text-blue-500" />
              1. Gerar Cópia de Segurança (Backup)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed font-sans font-medium">
              Gere um arquivo contendo todas as tabelas e dados do sistema, incluindo clientes, orçamentos, estoque, histórico de produção e configurações do financeiro. Guarde este arquivo em local seguro. No caso de perdas ou erros graves, utilize-o para restaurar o sistema.
            </p>
          </div>

          <div className="pt-2">
            {isExporting ? (
              <div className="flex flex-col gap-2 p-4 bg-blue-50 border border-blue-100 rounded-2xl text-blue-700">
                <div className="flex items-center gap-3">
                  <Loader2 className="animate-spin" size={18} />
                  <span className="text-xs font-black uppercase tracking-wider">Exportando toda base...</span>
                </div>
                <p className="text-[10px] text-blue-600 font-bold uppercase tracking-widest pl-7 italic font-mono">{exportProgress}</p>
              </div>
            ) : (
              <button
                id="btn-export-backup-now"
                type="button"
                onClick={handleExportBackup}
                className="w-full py-4 bg-slate-900 border border-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-850 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-slate-105"
              >
                <DownloadCloud size={16} /> Baixar Backup Completo
              </button>
            )}
          </div>
        </div>

        {/* Seção de Restauração (Enviar arquivo) */}
        <div className="bg-slate-50/50 p-6 sm:p-8 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <UploadCloud size={18} className="text-indigo-500" />
              2. Restaurar Dados de Backup
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed font-sans font-medium">
              Selecione um arquivo de backup previamente baixado (`.json`) para restaurar a base de dados inteira do sistema para aquele exato ponto temporal. Você poderá escolher mesclar os itens ou substituir a base antiga completamente.
            </p>
          </div>

          <div className="pt-2">
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              accept=".json" 
              className="hidden" 
            />
            
            <button
              id="btn-trigger-upload-backup"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="w-full py-4 bg-white border border-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-sm"
            >
              <UploadCloud size={16} className="text-slate-400" /> 
              {parsedBackup ? 'Alterar Arquivo Selecionado' : 'Selecionar Arquivo de Backup'}
            </button>
          </div>
        </div>
      </div>

      {/* Visualizador de Configurações Carregadas do Backup antes de confirmar */}
      {parsedBackup && (
        <div className="border border-slate-200 rounded-[32px] overflow-hidden bg-rose-50/5 p-6 md:p-8 space-y-6">
          <div className="flex justify-between items-start">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
                <FileJson size={20} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">Cópia Selecionada com Sucesso!</h4>
                <p className="text-xs text-slate-400 font-medium font-mono">Gerado em: {new Date(parsedBackup.exportedAt).toLocaleString('pt-BR')}</p>
              </div>
            </div>
            
            <button 
              onClick={() => {
                setParsedBackup(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="p-1 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Resumo visual rápido */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-4">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 leading-none">Conteúdo Encontrado na Cópia:</span>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[160px] overflow-y-auto pr-1">
              {Object.keys(parsedBackup.collections).map((key) => {
                const count = parsedBackup.collections[key]?.length || 0;
                const collName = COLLECTIONS_TO_BACKUP.find(c => c.id === key)?.label || key;
                return (
                  <div key={key} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex flex-col justify-center">
                    <span className="text-[9px] font-black text-slate-700 uppercase leading-snug line-clamp-1">{collName}</span>
                    <span className="text-xs font-black text-blue-600 mt-0.5">{count.toLocaleString()} registros</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Escolha do Método de Gravação */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setRestoreMode('merge')}
              className={`p-5 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                restoreMode === 'merge'
                  ? 'border-blue-600 bg-blue-50/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
              }`}
            >
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-800 tracking-tight leading-none">Modo Seguro: Mesclar e Atualizar</span>
                <p className="text-[10px] text-slate-400 font-medium leading-relaxed font-sans">
                  Insere ou atualiza os registros contidos no backup usando seu ID nativo. Itens criados originalmente após a cópia serão mantidos preservados.
                </p>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider mt-4 ${restoreMode === 'merge' ? 'text-blue-600' : 'text-slate-400'}`}>
                {restoreMode === 'merge' ? '✓ Selecionado (Recomendado)' : 'Escolher Mesclagem'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRestoreMode('clear')}
              className={`p-5 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                restoreMode === 'clear'
                  ? 'border-rose-600 bg-rose-50/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
              }`}
            >
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-800 tracking-tight leading-none">Modo Absoluto: Limpar e Substituir</span>
                <p className="text-[10px] text-slate-400 font-medium leading-relaxed font-sans">
                  Limpa inteiramente todas as coleções que estão descritas no backup antes de inseri-las. Qualquer alteração ou inserção feita após a exportação do backup será apagada.
                </p>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider mt-4 ${restoreMode === 'clear' ? 'text-rose-600' : 'text-slate-400'}`}>
                {restoreMode === 'clear' ? '⚠️ Selecionado (Destrutivo)' : 'Escolher Limpeza Total'}
              </span>
            </button>
          </div>

          {/* Botão de Confirmação */}
          <div className="pt-2">
            {isImporting ? (
              <div className="flex flex-col gap-2 p-4 bg-amber-50 border border-amber-100 rounded-2xl text-amber-700">
                <div className="flex items-center gap-3">
                  <Loader2 className="animate-spin" size={18} />
                  <span className="text-xs font-black uppercase tracking-wider">Restaurando dados... POR FAVOR NÃO FECHE O NAVEGADOR</span>
                </div>
                <p className="text-[10px] text-amber-600 font-bold uppercase tracking-widest pl-7 italic font-mono">{importProgress}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmationModel(true)}
                className={`w-full py-4 text-white rounded-2xl text-xs font-black uppercase tracking-widest active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-lg ${
                  restoreMode === 'clear' 
                    ? 'bg-rose-600 hover:bg-rose-700 hover:shadow-rose-100' 
                    : 'bg-emerald-600 hover:bg-emerald-700 hover:shadow-emerald-100'
                }`}
              >
                <RefreshCw size={16} /> Restaurar Cópia de Segurança Agora
              </button>
            )}
          </div>
        </div>
      )}

      {/* Caixa de Aviso de Responsabilidade */}
      <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl flex items-start gap-3">
        <Info className="text-amber-500 shrink-0 mt-0.5" size={18} />
        <div className="space-y-1">
          <h5 className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Aviso de Segurança & Cuidados</h5>
          <p className="text-xs text-amber-700 leading-relaxed font-sans font-medium">
            A restauração de backup reescreve os documentos diretamente na base do Firebase. Por segurança, realize a exportação de um backup de segurança temporário antes de restaurar qualquer arquivo mais antigo. Não atualize ou feche a página durante o processo de restauração para evitar integridade de chaves pela metade.
          </p>
        </div>
      </div>

      {/* Modal de Dupla Confirmação de Segurança */}
      {showConfirmationModel && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[999999]">
          <div className="bg-white rounded-[40px] p-8 max-w-md w-full border border-slate-100 shadow-2xl relative flex flex-col gap-6">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert size={24} />
            </div>

            <div className="text-center space-y-2">
              <h4 className="text-lg font-black text-slate-800 uppercase tracking-tight">Restauração de Segurança</h4>
              <p className="text-xs text-slate-500 font-medium font-sans leading-relaxed">
                Você escolheu restaurar os dados no modo <strong className="text-slate-800 uppercase">{restoreMode === 'clear' ? 'Limpar e Substituir' : 'Mesclar e Atualizar'}</strong>. 
                {restoreMode === 'clear' ? ' Isso irá exluir todas as faturas, OPs, clientes e registros criados após essa cópia de segurança.' : ' Isso atualizará os registros existentes e criará os ausentes.'} 
                Esta ação é final e irreversível.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmationModel(false)}
                className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-xl uppercase tracking-wider transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRestoreBackup}
                className={`flex-1 py-3 text-xs font-black text-white rounded-xl uppercase tracking-wider transition-all ${
                  restoreMode === 'clear' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Sim, Restaurar Dados
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
