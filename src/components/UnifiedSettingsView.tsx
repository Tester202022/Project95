import React, { useState, useRef, useEffect } from 'react';
import { 
  Database, 
  Sliders, 
  Trash2, 
  Settings, 
  ShieldAlert, 
  Users, 
  LogOut, 
  Check, 
  Save, 
  RotateCcw, 
  Download, 
  Upload, 
  Info, 
  HelpCircle, 
  Loader2, 
  QrCode, 
  Tag, 
  Box, 
  AlertTriangle, 
  FileText, 
  ChevronRight, 
  FileJson, 
  RefreshCw,
  ChevronDown,
  Trash,
  CreditCard,
  ShieldCheck,
  Undo2,
  FileCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { RecycleBinView } from './RecycleBinView';
import { BackupManager } from './BackupManager';
import { InterSettingsView } from './InterSettingsView';

// Sub-tabs of our unified settings panel
type SettingsTab = 'general' | 'labels' | 'recycle' | 'table_backups' | 'db_backup' | 'inter';

interface UnifiedSettingsViewProps {
  notify: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  currentProfile: any;
  hasPermission: (perm: string) => boolean;
  setCurrentProfile: (profile: any) => void;
  
  // Delivery sequence
  deliveryConfig: { nextNumber: number };
  tempNextSeqNum: number;
  setTempNextSeqNum: (num: number) => void;
  
  // Labels Configuration
  labelConfig: any;
  setLabelConfig: React.Dispatch<React.SetStateAction<any>>;
  generateLabelsPDFDoc: any;
  triggerBrowserPrint: any;
  
  // Recycle Bin / Log
  recycleBin: any[];
  restoreItemFromRecycleBin: (item: any) => Promise<void>;
  deletePermanentlyFromRecycleBin: (item: any, skipConfirm?: boolean) => Promise<void>;
  ordersBackups: any[];
  handleRestoreFromAutomatedBackup: (backup: any) => Promise<void>;

  // Global states for table backup restores
  setLabels: React.Dispatch<React.SetStateAction<any[]>>;
  setProducts: React.Dispatch<React.SetStateAction<any[]>>;
  setStock: React.Dispatch<React.SetStateAction<any[]>>;
}

export const UnifiedSettingsView: React.FC<UnifiedSettingsViewProps> = ({
  notify,
  currentProfile,
  hasPermission,
  setCurrentProfile,
  deliveryConfig,
  tempNextSeqNum,
  setTempNextSeqNum,
  labelConfig,
  setLabelConfig,
  generateLabelsPDFDoc,
  triggerBrowserPrint,
  recycleBin,
  restoreItemFromRecycleBin,
  deletePermanentlyFromRecycleBin,
  ordersBackups,
  handleRestoreFromAutomatedBackup,
  setLabels,
  setProducts,
  setStock
}) => {
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>('general');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Labels local file backup inputs & modals
  const labelsFileInputRef = useRef<HTMLInputElement>(null);
  const productsFileInputRef = useRef<HTMLInputElement>(null);
  const stockFileInputRef = useRef<HTMLInputElement>(null);

  const [labelsToRestore, setLabelsToRestore] = useState<any[]>([]);
  const [isLabelsRestoreModalOpen, setIsLabelsRestoreModalOpen] = useState(false);
  const [labelsRestoreMode, setLabelsRestoreMode] = useState<'merge' | 'clear'>('merge');

  const [productsToRestore, setProductsToRestore] = useState<any[]>([]);
  const [isProductsRestoreModalOpen, setIsProductsRestoreModalOpen] = useState(false);
  const [productsRestoreMode, setProductsRestoreMode] = useState<'merge' | 'clear'>('merge');

  const [stockToRestore, setStockToRestore] = useState<any[]>([]);
  const [isStockRestoreModalOpen, setIsStockRestoreModalOpen] = useState(false);
  const [stockRestoreMode, setStockRestoreMode] = useState<'merge' | 'clear'>('merge');

  // Unified backup (labels, products, stock combined)
  const unifiedFileInputRef = useRef<HTMLInputElement>(null);
  const [unifiedDataToRestore, setUnifiedDataToRestore] = useState<{ labels: any[], products: any[], stock: any[], recycleBin?: any[] } | null>(null);
  const [isUnifiedRestoreModalOpen, setIsUnifiedRestoreModalOpen] = useState(false);
  const [unifiedRestoreMode, setUnifiedRestoreMode] = useState<'merge' | 'clear'>('merge');

  // --- 1. TABLE BACKUPS (LABELS, PRODUCTS, STOCK) ---
  
  // Export Labels
  const handleExportBackupLabels = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/labels");
      if (!res.ok) throw new Error("Não foi possível ler as etiquetas do servidor.");
      const localLabels = await res.json();
      
      const jsonStr = JSON.stringify(localLabels, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_etiquetas_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Backup de ${localLabels.length} etiquetas gerado e baixado com sucesso!`, "success");
    } catch (err: any) {
      console.error(err);
      notify(`Erro ao exportar backup de etiquetas: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Import Labels File Change
  const handleLabelsFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        let labelList: any[] = [];
        if (Array.isArray(parsed)) {
          labelList = parsed;
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.labels)) labelList = parsed.labels;
          else if (parsed.collections && Array.isArray(parsed.collections.labels)) labelList = parsed.collections.labels;
          else throw new Error("Formato inválido. Lista de etiquetas não encontrada.");
        } else throw new Error("Formato de backup inválido.");
        
        const validLabels = labelList.filter(l => l && typeof l === 'object');
        if (validLabels.length === 0) throw new Error("Nenhuma etiqueta válida encontrada no arquivo.");
        
        const cleaned = validLabels.map(lbl => {
          const { _id, ...rest } = lbl;
          return { ...rest, id: lbl.id || _id || `lbl_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });
        
        setLabelsToRestore(cleaned);
        setIsLabelsRestoreModalOpen(true);
      } catch (err: any) {
        notify("Falha ao ler backup: " + err.message, "error");
      } finally {
        if (labelsFileInputRef.current) labelsFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Execute Labels Restore
  const handleExecuteRestoreLabels = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/labels/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: labelsRestoreMode === 'clear', labels: labelsToRestore })
      });
      if (!res.ok) throw new Error("Erro ao restaurar etiquetas no servidor.");
      const result = await res.json();
      
      const refreshedRes = await fetch("/api/labels");
      if (refreshedRes.ok) {
        const refreshed = await refreshedRes.json();
        if (Array.isArray(refreshed)) setLabels(refreshed);
      }
      notify(`Restauração de etiquetas concluída! ${result.count || labelsToRestore.length} salvas no servidor.`, "success");
      setIsLabelsRestoreModalOpen(false);
    } catch (err: any) {
      console.error(err);
      notify(`Erro ao restaurar etiquetas: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Export Products
  const handleExportBackupProducts = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Não foi possível ler os produtos do servidor.");
      const localProducts = await res.json();
      
      const jsonStr = JSON.stringify(localProducts, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_produtos_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Backup de ${localProducts.length} produtos gerado e baixado!`, "success");
    } catch (err: any) {
      console.error(err);
      notify(`Erro ao exportar produtos: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Import Products File Change
  const handleProductsFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        let productList: any[] = [];
        if (Array.isArray(parsed)) {
          productList = parsed;
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.products)) productList = parsed.products;
          else if (parsed.collections && Array.isArray(parsed.collections.products)) productList = parsed.collections.products;
          else throw new Error("Formato inválido. Lista de produtos não encontrada.");
        } else throw new Error("Formato de backup inválido.");
        
        const valid = productList.filter(p => p && typeof p === 'object');
        if (valid.length === 0) throw new Error("Nenhum produto válido encontrado no arquivo.");
        
        const cleaned = valid.map(p => {
          const { _id, ...rest } = p;
          return { ...rest, id: p.id || _id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });
        
        setProductsToRestore(cleaned);
        setIsProductsRestoreModalOpen(true);
      } catch (err: any) {
        notify("Falha ao ler backup de produtos: " + err.message, "error");
      } finally {
        if (productsFileInputRef.current) productsFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Execute Products Restore
  const handleExecuteRestoreProducts = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/products/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: productsRestoreMode === 'clear', products: productsToRestore })
      });
      if (!res.ok) throw new Error("Erro ao restaurar produtos no servidor.");
      const result = await res.json();
      
      const refreshedRes = await fetch("/api/products");
      if (refreshedRes.ok) {
        const refreshed = await refreshedRes.json();
        if (Array.isArray(refreshed)) setProducts(refreshed);
      }
      notify(`Restauração de produtos concluída! ${result.count || productsToRestore.length} salvos no servidor.`, "success");
      setIsProductsRestoreModalOpen(false);
    } catch (err: any) {
      console.error(err);
      notify(`Erro na restauração de produtos: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Export Stock
  const handleExportBackupStock = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/stock");
      if (!res.ok) throw new Error("Não foi possível ler o estoque do servidor.");
      const localStock = await res.json();
      
      const jsonStr = JSON.stringify(localStock, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_estoque_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Backup de ${localStock.length} itens de estoque gerado e baixado!`, "success");
    } catch (err: any) {
      console.error(err);
      notify(`Erro ao exportar estoque: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Import Stock File Change
  const handleStockFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        let stockList: any[] = [];
        if (Array.isArray(parsed)) {
          stockList = parsed;
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.stock)) stockList = parsed.stock;
          else if (parsed.collections && Array.isArray(parsed.collections.stock)) stockList = parsed.collections.stock;
          else throw new Error("Formato inválido. Lista de estoque não encontrada.");
        } else throw new Error("Formato de backup inválido.");
        
        const valid = stockList.filter(s => s && typeof s === 'object');
        if (valid.length === 0) throw new Error("Nenhum item de estoque válido encontrado.");
        
        const cleaned = valid.map(s => {
          const { _id, ...rest } = s;
          return { ...rest, id: s.id || _id || `stock_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });
        
        setStockToRestore(cleaned);
        setIsStockRestoreModalOpen(true);
      } catch (err: any) {
        notify("Falha ao ler backup de estoque: " + err.message, "error");
      } finally {
        if (stockFileInputRef.current) stockFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Execute Stock Restore
  const handleExecuteRestoreStock = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/stock/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: stockRestoreMode === 'clear', stock: stockToRestore })
      });
      if (!res.ok) throw new Error("Erro ao restaurar estoque no servidor.");
      const result = await res.json();
      
      const refreshedRes = await fetch("/api/stock");
      if (refreshedRes.ok) {
        const refreshed = await refreshedRes.json();
        if (Array.isArray(refreshed)) setStock(refreshed);
      }
      notify(`Restauração de estoque concluída! ${result.count || stockToRestore.length} salvos no servidor.`, "success");
      setIsStockRestoreModalOpen(false);
    } catch (err: any) {
      console.error(err);
      notify(`Erro na restauração de estoque: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- 1B. UNIFIED TABLE BACKUPS (ALL AT ONCE) ---

  // Export All Tables (Combined)
  const handleExportBackupAll = async () => {
    setIsSubmitting(true);
    try {
      // Fetch Labels
      const labelsRes = await fetch("/api/labels");
      if (!labelsRes.ok) throw new Error("Não foi possível ler as etiquetas.");
      const localLabels = await labelsRes.json();

      // Fetch Products
      const productsRes = await fetch("/api/products");
      if (!productsRes.ok) throw new Error("Não foi possível ler os produtos.");
      const localProducts = await productsRes.json();

      // Fetch Stock
      const stockRes = await fetch("/api/stock");
      if (!stockRes.ok) throw new Error("Não foi possível ler o estoque.");
      const localStock = await stockRes.json();

      // Fetch Recycle Bin (Lixeira)
      let localRecycleBin: any[] = [];
      try {
        const recycleRes = await fetch("/api/recycle-bin");
        if (recycleRes.ok) {
          localRecycleBin = await recycleRes.json();
        }
      } catch (e) {
        console.warn("Could not fetch local recycle bin, continuing backup without it:", e);
      }

      const combinedBackup = {
        backupVersion: 1,
        type: 'unified_tables_backup',
        labels: localLabels,
        products: localProducts,
        stock: localStock,
        recycleBin: localRecycleBin,
        exportedAt: new Date().toISOString()
      };

      const jsonStr = JSON.stringify(combinedBackup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');

      link.href = url;
      link.download = `backup_completo_tabelas_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      notify(`Backup unificado exportado com sucesso! (${localLabels.length} etiquetas, ${localProducts.length} produtos, ${localStock.length} itens de estoque, ${localRecycleBin.length} itens de lixeira)`, "success");
    } catch (err: any) {
      console.error(err);
      notify(`Erro ao exportar backup unificado: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Import All Tables File Change
  const handleUnifiedFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        
        if (!parsed || typeof parsed !== 'object') {
          throw new Error("Formato de backup inválido.");
        }

        let labelsList: any[] = [];
        let productsList: any[] = [];
        let stockList: any[] = [];
        let recycleBinList: any[] = [];

        // Check for unified format keys
        if (parsed.type === 'unified_tables_backup' || ('labels' in parsed && 'products' in parsed && 'stock' in parsed)) {
          labelsList = Array.isArray(parsed.labels) ? parsed.labels : [];
          productsList = Array.isArray(parsed.products) ? parsed.products : [];
          stockList = Array.isArray(parsed.stock) ? parsed.stock : [];
          recycleBinList = Array.isArray(parsed.recycleBin) ? parsed.recycleBin : [];
        } else {
          throw new Error("Este arquivo não parece ser um backup unificado válido (precisa conter etiquetas, produtos e estoque).");
        }

        // Clean labels
        const cleanedLabels = labelsList.filter(l => l && typeof l === 'object').map(lbl => {
          const { _id, ...rest } = lbl;
          return { ...rest, id: lbl.id || _id || `lbl_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });

        // Clean products
        const cleanedProducts = productsList.filter(p => p && typeof p === 'object').map(p => {
          const { _id, ...rest } = p;
          return { ...rest, id: p.id || _id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });

        // Clean stock
        const cleanedStock = stockList.filter(s => s && typeof s === 'object').map(s => {
          const { _id, ...rest } = s;
          return { ...rest, id: s.id || _id || `stock_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
        });

        // Clean recycle bin
        const cleanedRecycleBin = recycleBinList.filter(r => r && typeof r === 'object').map(r => {
          const { _id, ...rest } = r;
          return { ...rest, id: r.id || _id || `recycle_bin_${r.collectionName || 'unknown'}_${Date.now()}` };
        });

        setUnifiedDataToRestore({
          labels: cleanedLabels,
          products: cleanedProducts,
          stock: cleanedStock,
          recycleBin: cleanedRecycleBin
        });
        setIsUnifiedRestoreModalOpen(true);
      } catch (err: any) {
        notify("Falha ao ler backup unificado: " + err.message, "error");
      } finally {
        if (unifiedFileInputRef.current) unifiedFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Execute Combined/Unified Restore
  const handleExecuteRestoreUnified = async () => {
    if (!unifiedDataToRestore) return;
    setIsSubmitting(true);
    try {
      // 1. Restore Labels
      const labelsRes = await fetch("/api/labels/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: unifiedRestoreMode === 'clear', labels: unifiedDataToRestore.labels })
      });
      if (!labelsRes.ok) throw new Error("Erro ao restaurar etiquetas.");

      // 2. Restore Products
      const productsRes = await fetch("/api/products/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: unifiedRestoreMode === 'clear', products: unifiedDataToRestore.products })
      });
      if (!productsRes.ok) throw new Error("Erro ao restaurar produtos.");

      // 3. Restore Stock
      const stockRes = await fetch("/api/stock/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overwrite: unifiedRestoreMode === 'clear', stock: unifiedDataToRestore.stock })
      });
      if (!stockRes.ok) throw new Error("Erro ao restaurar estoque.");

      // 4. Restore Recycle Bin
      if (unifiedDataToRestore.recycleBin && unifiedDataToRestore.recycleBin.length > 0) {
        const recycleRes = await fetch("/api/recycle-bin/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ overwrite: unifiedRestoreMode === 'clear', recycleBin: unifiedDataToRestore.recycleBin })
        });
        if (!recycleRes.ok) throw new Error("Erro ao restaurar a lixeira local.");
      }

      // Refresh all lists
      const refreshedLabelsRes = await fetch("/api/labels");
      if (refreshedLabelsRes.ok) {
        const refreshed = await refreshedLabelsRes.json();
        if (Array.isArray(refreshed)) setLabels(refreshed);
      }

      const refreshedProductsRes = await fetch("/api/products");
      if (refreshedProductsRes.ok) {
        const refreshed = await refreshedProductsRes.json();
        if (Array.isArray(refreshed)) setProducts(refreshed);
      }

      const refreshedStockRes = await fetch("/api/stock");
      if (refreshedStockRes.ok) {
        const refreshed = await refreshedStockRes.json();
        if (Array.isArray(refreshed)) setStock(refreshed);
      }

      const recycleBinLength = unifiedDataToRestore.recycleBin ? unifiedDataToRestore.recycleBin.length : 0;
      notify(`Restauração unificada concluída com sucesso! Restaurados: ${unifiedDataToRestore.labels.length} etiquetas, ${unifiedDataToRestore.products.length} produtos, ${unifiedDataToRestore.stock.length} itens de estoque, ${recycleBinLength} itens de lixeira.`, "success");
      setIsUnifiedRestoreModalOpen(false);
      setUnifiedDataToRestore(null);
    } catch (err: any) {
      console.error(err);
      notify(`Erro na restauração unificada: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Define sidebar menu options
  const menuItems = [
    { id: 'general', label: 'Numeração de Entregas', icon: Settings },
    { id: 'labels', label: 'Layout de Etiquetas', icon: QrCode },
    { id: 'recycle', label: 'Lixeira & Auditoria', icon: Trash2 },
    { id: 'table_backups', label: 'Backup de Tabelas (JSON)', icon: FileJson },
    { id: 'db_backup', label: 'Backup Geral (Sistema)', icon: Database, adminOnly: true },
    { id: 'inter', label: 'Integração Banco Inter', icon: CreditCard }
  ].filter(item => {
    if (item.adminOnly && currentProfile?.role !== 'Administrador') return false;
    return true;
  });

  return (
    <div className="flex flex-col lg:flex-row gap-8 bg-slate-50/50 p-1 sm:p-2 md:p-4 rounded-[40px] border border-slate-100 min-h-[750px] font-sans">
      {/* Sidebar de Configurações */}
      <div className="w-full lg:w-72 bg-white rounded-[32px] border border-slate-100 p-4 shrink-0 shadow-sm flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="p-3 border-b border-slate-100 mb-4 text-center lg:text-left">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#2563eb]">Central Geral</span>
            <h2 className="text-xl font-black text-slate-900 tracking-tight leading-tight mt-0.5">Configurações</h2>
            <p className="text-xs text-slate-400 mt-1 font-semibold">Gerencie sequências, layouts, auditorias, backups e integrações do ERP.</p>
          </div>

          <div className="space-y-1">
            {menuItems.map(item => {
              const Icon = item.icon;
              const isSelected = activeSubTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSubTab(item.id as SettingsTab)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-xs font-extrabold transition-all text-left uppercase tracking-wider ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Icon size={16} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Informações da sessão */}
        <div className="mt-8 pt-4 border-t border-slate-100 p-3 flex items-center gap-3 bg-slate-50 rounded-2xl">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
            {currentProfile?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="overflow-hidden">
            <p className="text-[9px] font-extrabold text-slate-400 uppercase tracking-widest leading-none">Perfil Atual</p>
            <p className="text-xs font-black text-slate-800 truncate uppercase mt-1 tracking-tight leading-none">{currentProfile?.name}</p>
          </div>
        </div>
      </div>

      {/* Área de Conteúdo Ativo */}
      <div className="flex-1 min-w-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSubTab}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.15 }}
            className="h-full"
          >
            {/* 1. GERAL & ENTREGAS */}
            {activeSubTab === 'general' && (
              <div className="bg-white rounded-[32px] p-6 md:p-8 border border-slate-100 shadow-sm space-y-6">
                <div className="border-b border-slate-100 pb-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#2563eb]">Expedição &amp; Notas de Entrega</span>
                  <h3 className="text-xl font-black text-slate-900 leading-tight block mt-1">Numeração de Entregas</h3>
                  <p className="text-xs text-slate-500 font-medium">Configure o próximo sequencial de controle de Notas de Entrega.</p>
                </div>

                <div className="space-y-4 max-w-xl">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2">Próximo Número da Nota</label>
                    <input
                      type="number"
                      value={tempNextSeqNum}
                      onChange={(e) => setTempNextSeqNum(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full px-4 py-3.5 rounded-xl border border-slate-200 text-sm font-black focus:outline-none focus:ring-2 focus:ring-[#2563eb] bg-slate-50"
                      placeholder="Ex: 2100"
                    />
                    <p className="text-[11px] text-slate-400 font-medium leading-relaxed mt-2.5">
                      A partir deste momento, as próximas notas de entrega geradas no sistema seguirão esta numeração sequencialmente (Ex: se você definir 2100, a próxima nota será a 2100, depois 2101, 2102, etc.), independente do pedido. Esta numeração também será respeitada na sincronização das vendas no GestãoClick. Defina como vazio ou menor que 1 para desativar e usar o comportamento original.
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex gap-3 border-t border-slate-100 justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await setDoc(doc(db, 'settings', 'delivery_config'), { nextNumber: tempNextSeqNum });
                        notify("Configuração de numeração de notas de entregas salva com sucesso!", "success");
                      } catch (e: any) {
                        notify("Erro ao salvar configuração: " + e.message, "error");
                      }
                    }}
                    className="px-6 h-12 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md shadow-blue-100 flex items-center justify-center gap-2"
                  >
                    <Save size={14} /> Salvar Numeração
                  </button>
                </div>
              </div>
            )}

            {/* 2. LAYOUT DE ETIQUETAS */}
            {activeSubTab === 'labels' && (
              <div className="bg-white rounded-[32px] p-6 md:p-8 border border-slate-100 shadow-sm space-y-6">
                <div className="border-b border-slate-100 pb-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 font-sans">Dispositivo &amp; Ajuste de Papel</span>
                  <h3 className="text-xl font-black text-slate-900 leading-tight block mt-1">Configurações de Etiquetas térmicas</h3>
                  <p className="text-xs text-slate-500 font-medium">Ajuste o tamanho, quedas/carreiras e layout térmico para sua impressora de etiquetas Argox.</p>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                  {/* Controles */}
                  <div className="space-y-4">
                    {/* Layout de Carreiras */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Layout de Carreiras (Quedas)</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setLabelConfig((prev: any) => {
                            const updated = { ...prev, columnLayout: 'single' };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border ${
                            labelConfig.columnLayout === 'single'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-black'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          1 Carreira (Simples)
                        </button>
                        <button
                          type="button"
                          onClick={() => setLabelConfig((prev: any) => {
                            const updated = { ...prev, columnLayout: 'double' };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border ${
                            labelConfig.columnLayout === 'double'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-black'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          2 Carreiras (Duas Quedas)
                        </button>
                      </div>
                    </div>

                    {/* Método de Saída */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Ação ao Gerar Etiquetas</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setLabelConfig((prev: any) => {
                            const updated = { ...prev, outputMethod: 'print' };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border ${
                            labelConfig.outputMethod === 'print'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-black'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Abrir Impressora Direta
                        </button>
                        <button
                          type="button"
                          onClick={() => setLabelConfig((prev: any) => {
                            const updated = { ...prev, outputMethod: 'download' };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border ${
                            labelConfig.outputMethod === 'download'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-black'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Baixar Arquivo PDF
                        </button>
                      </div>
                    </div>

                    {/* Dimensões */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Largura (mm)</label>
                        <input
                          type="number"
                          value={labelConfig.labelWidth}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, labelWidth: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Altura (mm)</label>
                        <input
                          type="number"
                          value={labelConfig.labelHeight}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, labelHeight: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Gap (mm)</label>
                        <input
                          type="number"
                          disabled={labelConfig.columnLayout !== 'double'}
                          value={labelConfig.columnGap || 2}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, columnGap: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                    </div>

                    {/* QR Config */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">QR Code (mm)</label>
                        <input
                          type="number"
                          value={labelConfig.qrSize}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, qrSize: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Margem Dir (mm)</label>
                        <input
                          type="number"
                          value={labelConfig.qrMarginRight}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, qrMarginRight: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Margem Topo (mm)</label>
                        <input
                          type="number"
                          value={labelConfig.topMargin ?? 0}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, topMargin: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                    </div>

                    {/* Font settings */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Fonte Cliente (pt)</label>
                        <input
                          type="number"
                          value={labelConfig.clientFontSize || 10}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, clientFontSize: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Fonte Produto (pt)</label>
                        <input
                          type="number"
                          value={labelConfig.productFontSize || 8}
                          onChange={(e) => setLabelConfig((prev: any) => {
                            const updated = { ...prev, productFontSize: Number(e.target.value) };
                            localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                            return updated;
                          })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-800"
                        />
                      </div>
                    </div>

                    {/* Printer Name */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Identificação da Impressora Padrão</label>
                      <input
                        type="text"
                        value={labelConfig.printerName || ''}
                        onChange={(e) => setLabelConfig((prev: any) => {
                          const updated = { ...prev, printerName: e.target.value };
                          localStorage.setItem('souplastic_label_config', JSON.stringify(updated));
                          return updated;
                        })}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none text-slate-850"
                        placeholder="Ex: Argox OS-214 Plus, Elgin, Zebra"
                      />
                    </div>
                  </div>

                  {/* Preview da etiqueta */}
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col justify-between space-y-4">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#6366f1]">Prévia Dinâmica</span>
                      <p className="text-xs text-slate-400 mt-1">Renderização física simulada do layout atual:</p>
                    </div>

                    <div className="flex justify-center items-center py-6 bg-slate-100/50 p-4 rounded-xl border border-dashed border-slate-200 relative min-h-[160px]">
                      <div 
                        className={`flex ${labelConfig.columnLayout === 'double' ? 'flex-col' : 'flex-row'} items-center justify-center`}
                        style={{ gap: `${Math.min(24, Math.max(2, (labelConfig.columnGap ?? 2) * 1.5))}px` }}
                      >
                        {/* Sticker Render */}
                        {(() => {
                          const isPortraitPreview = labelConfig.labelHeight > labelConfig.labelWidth;
                          const previewW = Math.max(45, Math.min(130, labelConfig.labelWidth * 2.2));
                          const previewH = Math.max(45, Math.min(130, labelConfig.labelHeight * 2.2));
                          return (
                            <div 
                              style={{ width: `${previewW}px`, height: `${previewH}px` }}
                              className="bg-white border-2 border-dashed border-indigo-300 rounded-md relative shadow-md p-1 overflow-hidden flex flex-col justify-between"
                            >
                              <div className="bg-indigo-600 text-white flex items-center justify-center font-black tracking-wider uppercase text-center" 
                                   style={{ height: '14%', fontSize: '6px' }}>
                                SOUPLASTIC - IDENTIFICADO
                              </div>
                              <div className="flex flex-1 items-center justify-center gap-1 mt-1">
                                <span className="font-black text-slate-800 text-[6px] truncate">ESTOQUE</span>
                                <QrCode size={14} className="text-slate-600 shrink-0" />
                              </div>
                              <div className="font-extrabold text-slate-500 text-[5px] text-center leading-none mb-0.5">
                                BOBINA AMBIENTE
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          notify("Gerando etiqueta de teste...", "info");
                          const testDoc = await generateLabelsPDFDoc([
                            { id: 'SAMPLE-01', productName: 'BOB_TESTE_A', labelIndex: 1, totalLabels: 2, quantity: 50 },
                            { id: 'SAMPLE-02', productName: 'BOB_TESTE_B', labelIndex: 2, totalLabels: 2, quantity: 50 }
                          ], { id: '9999', clientName: 'DISTRIBUIDORA SOUPLASTIC' }, labelConfig);
                          
                          if (labelConfig.outputMethod === 'print') {
                            triggerBrowserPrint(testDoc);
                            notify("Diálogo de impressão aberto para teste!", "success");
                          } else {
                            testDoc.save('teste-etiquetas-argox.pdf');
                            notify("PDF de teste baixado com sucesso!", "success");
                          }
                        } catch (err: any) {
                          notify(`Erro na etiqueta de teste: ${err.message}`, "error");
                        }
                      }}
                      className="w-full py-2.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 rounded-xl text-center text-xs text-indigo-600 font-extrabold transition-all flex items-center justify-center gap-2"
                    >
                      <QrCode size={14} /> Imprimir Etiqueta de Teste
                    </button>
                  </div>
                </div>

                <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl flex items-start gap-3 text-amber-800">
                  <Info className="text-amber-500 shrink-0 mt-0.5" size={18} />
                  <div className="space-y-1.5 text-xs font-medium">
                    <h5 className="text-[10px] font-black uppercase text-amber-900 tracking-wider">⚡ Impressão Direta Automática (Kiosk Mode)</h5>
                    <p>Como solicitado pelo usuário, todas as configurações de etiquetas ficam aqui centralizadas. Para disparar as etiquetas diretamente à Argox de forma instantânea sem clicar em "Confirmar" na caixa do Chrome, adicione a flag <code className="bg-white/80 px-1 border border-amber-300 font-mono">--kiosk-printing</code> no destino do atalho do seu Chrome.</p>
                  </div>
                </div>
              </div>
            )}

            {/* 3. LIXEIRA & AUDITORIA */}
            {activeSubTab === 'recycle' && (
              <div className="bg-white rounded-[32px] p-1 border border-slate-100 shadow-sm overflow-hidden">
                <RecycleBinView 
                  recycleBin={recycleBin}
                  onRestore={restoreItemFromRecycleBin}
                  onDeletePermanently={deletePermanentlyFromRecycleBin}
                  notify={notify}
                  currentUserRole={currentProfile?.role}
                  ordersBackups={ordersBackups}
                  onRestoreBackup={handleRestoreFromAutomatedBackup}
                />
              </div>
            )}

            {/* 4. BACKUP DE TABELAS (JSON) */}
            {activeSubTab === 'table_backups' && (
              <div className="bg-white rounded-[32px] p-6 md:p-8 border border-slate-100 shadow-sm space-y-8">
                <div className="border-b border-slate-100 pb-5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-teal-600">Exportação &amp; Importação</span>
                  <h3 className="text-xl font-black text-slate-900 leading-tight block mt-1">Backup &amp; Restauração de Tabelas</h3>
                  <p className="text-xs text-slate-500 font-medium">Baixe arquivos JSON unificados ou individuais para etiquetas, produtos e itens de estoque, ou envie backups anteriores.</p>
                </div>

                {/* BACKUP UNIFICADO (ETIQUETAS, PRODUTOS E ESTOQUE JUNTOS) */}
                <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-100 p-6 rounded-[24px] space-y-4 md:space-y-0 md:flex md:items-center md:justify-between gap-6">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase rounded-md">Recomendado</span>
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <FileJson size={16} className="text-emerald-600" /> Backup Geral de Tabelas (Tudo em Um)
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500 font-medium">Baixe um único arquivo contendo todas as etiquetas, produtos e o estoque ao mesmo tempo para facilitar.</p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 min-w-[280px]">
                    <button
                      onClick={handleExportBackupAll}
                      disabled={isSubmitting}
                      className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white rounded-xl py-3 px-4 text-xs font-black uppercase tracking-wider hover:bg-emerald-700 transition"
                    >
                      <Download size={14} /> Exportar Tudo
                    </button>
                    <button
                      onClick={() => unifiedFileInputRef.current?.click()}
                      disabled={isSubmitting}
                      className="flex-1 flex items-center justify-center gap-2 border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 rounded-xl py-3 px-4 text-xs font-black uppercase tracking-wider transition"
                    >
                      <Upload size={14} /> Restaurar Tudo
                    </button>
                    <input 
                      type="file" 
                      ref={unifiedFileInputRef} 
                      onChange={handleUnifiedFileChange} 
                      accept=".json" 
                      style={{ display: 'none' }} 
                    />
                  </div>
                </div>

                <div className="relative flex items-center justify-center py-2">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-100"></div>
                  </div>
                  <span className="relative px-3 bg-white text-[10px] font-black text-slate-400 uppercase tracking-widest">Ou Exportar Individualmente</span>
                </div>

                {/* Grid de Controles de Import/Export por tabela */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Tabela de Etiquetas */}
                  <div className="border border-slate-100 p-6 rounded-2xl bg-indigo-50/20 space-y-4 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                        <Tag size={18} />
                      </div>
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wide">1. Etiquetas de Lote</h4>
                      <p className="text-xs text-slate-400 font-semibold font-sans leading-relaxed">Gerencie o backup das etiquetas térmicas cadastradas locais.</p>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-slate-100/50">
                      <button
                        onClick={handleExportBackupLabels}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white rounded-xl py-3 text-xs font-black uppercase tracking-wider hover:bg-indigo-700 transition"
                      >
                        <Download size={14} /> Exportar JSON
                      </button>
                      <button
                        onClick={() => labelsFileInputRef.current?.click()}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 border border-indigo-200 text-indigo-700 hover:bg-indigo-100/30 rounded-xl py-3 text-xs font-black uppercase tracking-wider transition"
                      >
                        <Upload size={14} /> Importar &amp; Restaurar
                      </button>
                      <input 
                        type="file" 
                        ref={labelsFileInputRef} 
                        onChange={handleLabelsFileChange} 
                        accept=".json" 
                        style={{ display: 'none' }} 
                      />
                    </div>
                  </div>

                  {/* Tabela de Produtos */}
                  <div className="border border-slate-100 p-6 rounded-2xl bg-teal-50/20 space-y-4 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-xl flex items-center justify-center">
                        <Box size={18} />
                      </div>
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wide">2. Produtos</h4>
                      <p className="text-xs text-slate-400 font-semibold font-sans leading-relaxed">Gerencie a exportação e importação de todo o cadastro de produtos.</p>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-slate-100/50">
                      <button
                        onClick={handleExportBackupProducts}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 bg-teal-600 text-white rounded-xl py-3 text-xs font-black uppercase tracking-wider hover:bg-teal-700 transition"
                      >
                        <Download size={14} /> Exportar JSON
                      </button>
                      <button
                        onClick={() => productsFileInputRef.current?.click()}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 border border-teal-200 text-teal-700 hover:bg-teal-100/30 rounded-xl py-3 text-xs font-black uppercase tracking-wider transition"
                      >
                        <Upload size={14} /> Importar &amp; Restaurar
                      </button>
                      <input 
                        type="file" 
                        ref={productsFileInputRef} 
                        onChange={handleProductsFileChange} 
                        accept=".json" 
                        style={{ display: 'none' }} 
                      />
                    </div>
                  </div>

                  {/* Tabela de Estoque */}
                  <div className="border border-slate-100 p-6 rounded-2xl bg-amber-50/20 space-y-4 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center">
                        <Database size={18} />
                      </div>
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wide">3. Estoque de Materiais</h4>
                      <p className="text-xs text-slate-400 font-semibold font-sans leading-relaxed">Gerencie backups e substituições rápidas de quantidades em estoque.</p>
                    </div>

                    <div className="space-y-2 pt-4 border-t border-slate-100/50">
                      <button
                        onClick={handleExportBackupStock}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 bg-amber-600 text-white rounded-xl py-3 text-xs font-black uppercase tracking-wider hover:bg-amber-750 transition"
                      >
                        <Download size={14} /> Exportar JSON
                      </button>
                      <button
                        onClick={() => stockFileInputRef.current?.click()}
                        disabled={isSubmitting}
                        className="w-full flex items-center justify-center gap-2 border border-amber-200 text-amber-700 hover:bg-amber-100/30 rounded-xl py-3 text-xs font-black uppercase tracking-wider transition"
                      >
                        <Upload size={14} /> Importar &amp; Restaurar
                      </button>
                      <input 
                        type="file" 
                        ref={stockFileInputRef} 
                        onChange={handleStockFileChange} 
                        accept=".json" 
                        style={{ display: 'none' }} 
                      />
                    </div>
                  </div>
                </div>

                {/* MODAIS DE DUPLO DIÁLOGO DE IMPORT */}
                {/* 1. Modal Restaurar Etiquetas */}
                <AnimatePresence>
                  {isLabelsRestoreModalOpen && (
                    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsLabelsRestoreModalOpen(false)}>
                      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-slate-100" onClick={(e) => e.stopPropagation()}>
                        <h4 className="text-lg font-black text-slate-900 uppercase">Restaurar Etiquetas ({labelsToRestore.length})</h4>
                        <p className="text-xs text-slate-500 mt-2">Escolha se deseja mesclar as etiquetas ou apagar as existentes antes de salvar.</p>
                        
                        <div className="grid grid-cols-2 gap-2 my-5">
                          <button type="button" onClick={() => setLabelsRestoreMode('merge')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${labelsRestoreMode === 'merge' ? 'border-blue-600 bg-blue-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-800">Mesclar</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Preserva as etiquetas atuais no servidor.</span>
                          </button>
                          <button type="button" onClick={() => setLabelsRestoreMode('clear')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${labelsRestoreMode === 'clear' ? 'border-rose-600 bg-rose-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-850">Substituir</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Apaga a tabela inteira antes de importar.</span>
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button onClick={() => setIsLabelsRestoreModalOpen(false)} className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-150 rounded-xl uppercase">Cancelar</button>
                          <button onClick={handleExecuteRestoreLabels} className="flex-1 py-3 text-xs font-black text-white bg-indigo-600 rounded-xl uppercase hover:bg-indigo-700">Confirmar Restauro</button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                {/* 2. Modal Restaurar Produtos */}
                <AnimatePresence>
                  {isProductsRestoreModalOpen && (
                    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsProductsRestoreModalOpen(false)}>
                      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-slate-100" onClick={(e) => e.stopPropagation()}>
                        <h4 className="text-lg font-black text-slate-900 uppercase">Restaurar Produtos ({productsToRestore.length})</h4>
                        <p className="text-xs text-slate-500 mt-2">Escolha o método de gravação de produtos no servidor local:</p>
                        
                        <div className="grid grid-cols-2 gap-2 my-5">
                          <button type="button" onClick={() => setProductsRestoreMode('merge')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${productsRestoreMode === 'merge' ? 'border-blue-600 bg-blue-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-800">Mesclar</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Preserva produtos sem colidir IDs.</span>
                          </button>
                          <button type="button" onClick={() => setProductsRestoreMode('clear')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${productsRestoreMode === 'clear' ? 'border-rose-600 bg-rose-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-850">Substituir</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Limpa a tabela antiga antes de restaurar.</span>
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button onClick={() => setIsProductsRestoreModalOpen(false)} className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-150 rounded-xl uppercase">Cancelar</button>
                          <button onClick={handleExecuteRestoreProducts} className="flex-1 py-3 text-xs font-black text-white bg-teal-600 rounded-xl uppercase hover:bg-teal-700">Confirmar Restauro</button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                {/* 3. Modal Restaurar Estoque */}
                <AnimatePresence>
                  {isStockRestoreModalOpen && (
                    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsStockRestoreModalOpen(false)}>
                      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-slate-100" onClick={(e) => e.stopPropagation()}>
                        <h4 className="text-lg font-black text-slate-900 uppercase">Restaurar Estoque ({stockToRestore.length})</h4>
                        <p className="text-xs text-slate-500 mt-2">Escolha o método de gravação para a tabela física de estoque:</p>
                        
                        <div className="grid grid-cols-2 gap-2 my-5">
                          <button type="button" onClick={() => setStockRestoreMode('merge')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${stockRestoreMode === 'merge' ? 'border-blue-600 bg-blue-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-800">Mesclar</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Soma ou atualiza registros de estoque.</span>
                          </button>
                          <button type="button" onClick={() => setStockRestoreMode('clear')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${stockRestoreMode === 'clear' ? 'border-rose-600 bg-rose-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-850">Substituir</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Esvazia o estoque local antes do salvamento.</span>
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button onClick={() => setIsStockRestoreModalOpen(false)} className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-150 rounded-xl uppercase">Cancelar</button>
                          <button onClick={handleExecuteRestoreStock} className="flex-1 py-3 text-xs font-black text-white bg-amber-600 rounded-xl uppercase hover:bg-amber-700">Confirmar Restauro</button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>

                {/* 4. Modal Restaurar Tudo (Unificado) */}
                <AnimatePresence>
                  {isUnifiedRestoreModalOpen && unifiedDataToRestore && (
                    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsUnifiedRestoreModalOpen(false)}>
                      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-slate-100" onClick={(e) => e.stopPropagation()}>
                        <h4 className="text-lg font-black text-slate-900 uppercase">Restaurar Banco Completo</h4>
                        <p className="text-xs text-slate-500 mt-2">Você está prestes a restaurar os seguintes dados de uma só vez:</p>
                        
                        <div className="my-3 p-3 bg-slate-50 rounded-xl space-y-1 text-xs font-semibold text-slate-700">
                          <p className="flex justify-between"><span>🏷️ Etiquetas:</span> <span className="font-mono text-slate-900">{unifiedDataToRestore.labels.length}</span></p>
                          <p className="flex justify-between"><span>📦 Produtos:</span> <span className="font-mono text-slate-900">{unifiedDataToRestore.products.length}</span></p>
                          <p className="flex justify-between"><span>🔋 Estoque:</span> <span className="font-mono text-slate-900">{unifiedDataToRestore.stock.length}</span></p>
                          {unifiedDataToRestore.recycleBin !== undefined && (
                            <p className="flex justify-between"><span>🗑️ Lixeira:</span> <span className="font-mono text-slate-900">{unifiedDataToRestore.recycleBin.length}</span></p>
                          )}
                        </div>

                        <p className="text-xs text-slate-500">Selecione o método de gravação para a restauração:</p>
                        
                        <div className="grid grid-cols-2 gap-2 my-4">
                          <button type="button" onClick={() => setUnifiedRestoreMode('merge')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${unifiedRestoreMode === 'merge' ? 'border-emerald-600 bg-emerald-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-800">Mesclar</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Preserva itens atuais e adiciona novos.</span>
                          </button>
                          <button type="button" onClick={() => setUnifiedRestoreMode('clear')} className={`p-4 rounded-xl border text-left flex flex-col justify-between ${unifiedRestoreMode === 'clear' ? 'border-rose-600 bg-rose-50/10' : 'border-slate-200'}`}>
                            <span className="text-xs font-black text-slate-850">Substituir</span>
                            <span className="text-[10px] text-slate-400 font-medium mt-1">Apaga tabelas antes de salvar o backup.</span>
                          </button>
                        </div>

                        <div className="flex gap-2">
                          <button onClick={() => setIsUnifiedRestoreModalOpen(false)} className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-150 rounded-xl uppercase">Cancelar</button>
                          <button onClick={handleExecuteRestoreUnified} className="flex-1 py-3 text-xs font-black text-white bg-emerald-600 rounded-xl uppercase hover:bg-emerald-700">Confirmar Restauro</button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* 5. BACKUP GERAL (DB) */}
            {activeSubTab === 'db_backup' && (
              <div className="h-full">
                <BackupManager notify={notify} />
              </div>
            )}

            {/* 6. INTEGRAÇÃO BANCO INTER */}
            {activeSubTab === 'inter' && (
              <div className="h-full">
                <InterSettingsView notify={notify} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
