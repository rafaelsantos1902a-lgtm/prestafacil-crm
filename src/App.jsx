import React, { useState, useEffect } from 'react';
import { 
  Wallet, TrendingUp, PiggyBank, Search, Plus, MoreVertical, 
  CheckCircle2, Calendar, User, FileText, Printer, X, 
  MessageCircle, Edit, Trash2, AlertCircle, RefreshCw, 
  History, ArrowDownRight, ArrowUpRight, Cloud, Download, Upload, ListChecks, Save, FileJson
} from 'lucide-react';

import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, addDoc, updateDoc, deleteDoc, writeBatch, query, getDocs } from 'firebase/firestore';

if (typeof window !== 'undefined') {
  window.tailwind = window.tailwind || { config: {} };
}

// 1. CONFIGURACIÓN FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyCBKn0LYIjkSc27lBJ6nzm-V4h2SdI7uz4",
  authDomain: "prestafacil-4e73a.firebaseapp.com",
  projectId: "prestafacil-4e73a",
  storageBucket: "prestafacil-4e73a.firebasestorage.app",
  messagingSenderId: "48360971872",
  appId: "1:48360971872:web:ccbc86eab3deef1e3e6d05"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const rawAppId = typeof __app_id !== 'undefined' ? __app_id : 'prestafacil-default';
const appId = rawAppId.replace(/\//g, '_');

export default function App() {
  const [user, setUser] = useState(null);
  const [loans, setLoans] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('activos');
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [authError, setAuthError] = useState(null);
  
  // Modales
  const [currentLoan, setCurrentLoan] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showNewLoanModal, setShowNewLoanModal] = useState(false);
  const [showCashModal, setShowCashModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [systemMessage, setSystemMessage] = useState(null);
  
  // Formularios
  const [migrationText, setMigrationText] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [newLoanForm, setNewLoanForm] = useState({
    client: '', phone: '', calcMethod: 'interes', capital: '', interestRate: '', fixedQuota: '', installments: '', freqDays: 15
  });
  const [editForm, setEditForm] = useState({
    client: '', phone: '', debt: '', remaining: '', status: ''
  });
  const [renewForm, setRenewForm] = useState({
    capital: '', calcMethod: 'interes', interestRate: '', fixedQuota: '', installments: '', freqDays: 15
  });
  const [cashForm, setCashForm] = useState({ type: 'INYECCION', amount: '', concept: '' });

  // Autenticación
  useEffect(() => {
    const initAuth = async () => {
      try { await signInAnonymously(auth); } 
      catch (error) { setAuthError("⚠️ Conexión fallida."); }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => { if (u) setUser(u); });
    return () => unsubscribe();
  }, []);

  // Carga en tiempo real
  useEffect(() => {
    if (!user) return;
    const unsubLoans = onSnapshot(collection(db, 'artifacts', appId, 'users', user.uid, 'loans'), (s) => {
      setLoans(s.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const unsubTrans = onSnapshot(collection(db, 'artifacts', appId, 'users', user.uid, 'transactions'), (s) => {
      const t = s.docs.map(d => ({ id: d.id, ...d.data() }));
      t.sort((a, b) => new Date(b.date) - new Date(a.date));
      setTransactions(t);
    });
    return () => { unsubLoans(); unsubTrans(); };
  }, [user]);

  // Totales
  const cajaDisponible = transactions.reduce((t, tr) => tr.type === 'RETIRO' ? t - tr.amount : t + tr.amount, 0);
  const capitalEnCalle = loans.reduce((t, l) => l.status === 'ACTIVO' ? t + (l.remaining || 0) : t, 0);
  
  const uniqueClients = Array.from(new Set(loans.map(l => l.client)))
    .map(name => loans.find(l => l.client === name));

  const formatMoney = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n || 0);

  // MIGRACIÓN Y BACKUP
  const handleExportBackup = () => {
    const data = { loans, transactions, exportDate: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_prestafacil_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    setSystemMessage("📥 Backup generado y descargado.");
  };

  const handleMigrateData = async () => {
    if (!migrationText.trim()) return;
    try {
      let parsed = JSON.parse(migrationText);
      const dataLoans = Array.isArray(parsed) ? parsed : (parsed.loans || []);
      const dataCash = parsed.capitalHistory || parsed.transactions || [];
      
      const loansRef = collection(db, 'artifacts', appId, 'users', user.uid, 'loans');
      const transRef = collection(db, 'artifacts', appId, 'users', user.uid, 'transactions');
      
      for (const item of dataLoans) {
        const totalDebt = parseFloat(item.totalDebt || item.debt || 0);
        const paid = parseFloat(item.paid || 0);
        await addDoc(loansRef, {
          client: item.client || 'Sin nombre',
          phone: item.phone || '',
          date: item.startDate || item.date || new Date().toLocaleDateString('es-DO'),
          progress: totalDebt > 0 ? Math.round((paid / totalDebt) * 100) : 0,
          debt: totalDebt,
          remaining: totalDebt - paid,
          status: (item.status === 'active' || item.status === 'completed' || item.status === 'ACTIVO') ? 
                  (item.status === 'completed' ? 'PAGADO' : 'ACTIVO') : 'ACTIVO',
          freqDays: item.freqDays || 15,
          installments: item.term || 1
        });
      }

      for (const cashItem of dataCash) {
        await addDoc(transRef, {
          type: (cashItem.amount >= 0 || cashItem.type === 'INYECCION') ? 'INYECCION' : 'RETIRO',
          amount: Math.abs(cashItem.amount),
          concept: cashItem.note || cashItem.concept || 'Movimiento Migrado',
          date: cashItem.date || new Date().toISOString()
        });
      }

      setSystemMessage("✅ Restauración completada.");
      setShowMigrationModal(false);
      setMigrationText('');
    } catch (e) {
      setSystemMessage("❌ Formato JSON inválido.");
    }
  };

  // FUNCIONES DE NEGOCIO
  const calculateSchedule = (loan) => {
    if (!loan) return [];
    const schedule = [];
    const startDate = new Date(loan.date);
    const freq = loan.freqDays || 15;
    const totalInst = loan.installments || 1;
    const quotaAmount = loan.debt / totalInst;
    for (let i = 1; i <= totalInst; i++) {
      const dueDate = new Date(startDate);
      dueDate.setDate(startDate.getDate() + (freq * i));
      schedule.push({ num: i, date: dueDate.toLocaleDateString('es-DO'), amount: quotaAmount });
    }
    return schedule;
  };

  const handleWhatsAppSchedule = () => {
    const sched = calculateSchedule(currentLoan);
    let text = `📅 *PLAN DE PAGOS - PRESTAFÁCIL*%0A👤 *Cliente:* ${currentLoan.client}%0A💵 *Total:* ${formatMoney(currentLoan.debt)}%0A---------------------------%0A`;
    sched.forEach(s => { text += `🔹 Cuota ${s.num}: ${s.date} - ${formatMoney(s.amount)}%0A`; });
    window.open(`https://wa.me/1${currentLoan.phone?.replace(/\D/g, '')}?text=${text}`, '_blank');
  };

  const handleClientNameChange = (e) => {
    const name = e.target.value;
    const existing = uniqueClients.find(c => c.client.toLowerCase() === name.toLowerCase());
    setNewLoanForm({ ...newLoanForm, client: name, phone: existing ? existing.phone : newLoanForm.phone });
  };

  const handleSaveNewLoan = async (e) => {
    e.preventDefault();
    const cap = parseFloat(newLoanForm.capital);
    const inst = parseInt(newLoanForm.installments);
    const total = newLoanForm.calcMethod === 'fija' ? parseFloat(newLoanForm.fixedQuota) * inst : cap + (cap * (parseFloat(newLoanForm.interestRate) / 100));
    if (cap > cajaDisponible) return setSystemMessage("⚠️ Fondos insuficientes en caja.");
    try {
      await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'loans'), { 
        client: newLoanForm.client, phone: newLoanForm.phone, date: new Date().toLocaleDateString('es-DO'), 
        progress: 0, debt: total, remaining: total, status: 'ACTIVO', freqDays: parseInt(newLoanForm.freqDays), installments: inst
      });
      await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'transactions'), { 
        type: 'RETIRO', amount: cap, concept: `Préstamo: ${newLoanForm.client}`, date: new Date().toISOString() 
      });
      setShowNewLoanModal(false);
      setNewLoanForm({ client: '', phone: '', calcMethod: 'interes', capital: '', interestRate: '', fixedQuota: '', installments: '', freqDays: 15 });
    } catch (e) { console.error(e); }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!window.confirm("⚠️ ¿Seguro que desea modificar los valores originales de este préstamo?")) return;
    try {
      const prog = Math.round(((editForm.debt - editForm.remaining) / editForm.debt) * 100);
      await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'loans', currentLoan.id), {
        ...editForm,
        debt: parseFloat(editForm.debt),
        remaining: parseFloat(editForm.remaining),
        progress: prog
      });
      setShowEditModal(false);
      setSystemMessage("✅ Registro actualizado.");
    } catch (e) { setSystemMessage("Error al editar."); }
  };

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    if (!currentLoan) return;
    const monto = parseFloat(paymentAmount) || 0;
    const resta = Math.max(0, currentLoan.remaining - monto);
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'loans', currentLoan.id), { 
        remaining: resta, progress: Math.round(((currentLoan.debt - resta) / currentLoan.debt) * 100), status: resta === 0 ? 'PAGADO' : 'ACTIVO' 
      });
      await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'transactions'), { 
        type: 'INYECCION', amount: monto, concept: `Pago: ${currentLoan.client}`, date: new Date().toISOString() 
      });
      setShowPaymentModal(false); setShowReceiptModal(true);
    } catch (e) { console.error(e); }
  };

  const closeAllModals = () => { 
    setShowPaymentModal(false); setShowReceiptModal(false); setShowNewLoanModal(false); 
    setShowCashModal(false); setShowRenewModal(false); setShowMigrationModal(false); 
    setShowScheduleModal(false); setShowEditModal(false); setCurrentLoan(null); setSystemMessage(null);
  };

  const displayLoans = loans.filter(l => activeTab === 'activos' ? l.status === 'ACTIVO' : (l.status === 'PAGADO' || l.status === 'RENOVADO'));

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans text-slate-800 pb-20 relative text-sm">
      <style>{`@media print { body * { visibility: hidden; } #receipt-printable-area, #receipt-printable-area * { visibility: visible; } #receipt-printable-area { position: absolute; left: 0; top: 0; width: 100%; } }`}</style>
      
      <nav className="bg-white border-b px-6 py-4 flex justify-between items-center sticky top-0 z-50 shadow-sm">
        <div className="flex items-center gap-2"><div className="bg-slate-900 p-2 rounded-lg"><PiggyBank className="w-5 h-5 text-white" /></div><span className="text-xl font-bold tracking-tight">PrestaFácil CRM</span></div>
        <div className="flex gap-2">
            <button onClick={handleExportBackup} title="Bajar Copia de Seguridad" className="bg-white border p-2 rounded-full hover:bg-slate-50 text-slate-600"><Download className="w-4 h-4" /></button>
            <button onClick={() => setShowMigrationModal(true)} className="bg-slate-900 text-white px-4 py-2 rounded-full font-bold text-xs flex items-center gap-2 hover:bg-black transition-all"><Upload className="w-4 h-4" /> Restaurar Sistema</button>
        </div>
      </nav>

      {systemMessage && (
        <div className="fixed top-6 right-6 z-[100] bg-slate-900 text-white p-5 rounded-2xl shadow-2xl animate-in slide-in-from-top-4 flex items-center gap-4 border border-slate-700">
          <AlertCircle className="w-6 h-6 text-blue-400" />
          <p className="font-bold pr-4">{systemMessage}</p>
          <button onClick={() => setSystemMessage(null)} className="p-1 hover:bg-slate-800 rounded-full"><X className="w-4 h-4" /></button>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* KPI DASHBOARD */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <div className="bg-slate-900 rounded-[2rem] p-7 relative overflow-hidden shadow-xl border-2 border-slate-800">
            <div className="flex justify-between items-start relative z-10">
              <p className="text-slate-400 uppercase tracking-widest text-[10px] font-black">Caja Disponible</p>
              <button onClick={() => setShowCashModal(true)} className="bg-slate-800 text-[10px] px-4 py-2 rounded-xl text-white hover:bg-slate-700 font-bold transition-colors">AJUSTAR</button>
            </div>
            <h2 className="text-5xl font-black mt-3 relative z-10 text-white tracking-tighter">{formatMoney(cajaDisponible)}</h2>
            <Wallet className="absolute -right-6 -bottom-6 w-32 h-32 text-white opacity-5" />
          </div>
          <div className="bg-white rounded-[2rem] p-7 border border-slate-100 flex justify-between items-center shadow-sm">
            <div><p className="text-slate-400 text-[10px] font-black uppercase tracking-wider mb-1">Capital en Calle</p><h2 className="text-3xl font-black text-slate-800 tracking-tight">{formatMoney(capitalEnCalle)}</h2></div>
            <div className="bg-blue-50 p-4 rounded-3xl text-blue-600"><TrendingUp className="w-8 h-8" /></div>
          </div>
          <div className="bg-white rounded-[2rem] p-7 border border-slate-100 flex justify-between items-center shadow-sm">
            <div><p className="text-slate-400 text-[10px] font-black uppercase tracking-wider mb-1">Préstamos Activos</p><h2 className="text-3xl font-black text-emerald-600 tracking-tight">{loans.filter(l=>l.status==='ACTIVO').length}</h2></div>
            <div className="bg-emerald-50 p-4 rounded-3xl text-emerald-600"><User className="w-8 h-8" /></div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-center mb-8 gap-4">
          <div className="bg-white p-1.5 rounded-2xl border border-slate-100 flex shadow-sm">
            <button onClick={() => setActiveTab('activos')} className={`px-8 py-3 rounded-xl font-black text-[10px] uppercase transition-all ${activeTab === 'activos' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}>Activos</button>
            <button onClick={() => setActiveTab('historial')} className={`px-8 py-3 rounded-xl font-black text-[10px] uppercase transition-all ${activeTab === 'historial' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}>Finalizados</button>
          </div>
          <button onClick={() => setShowNewLoanModal(true)} className="w-full sm:w-auto bg-blue-600 text-white px-10 py-4 rounded-[1.5rem] font-black uppercase text-[11px] tracking-widest shadow-xl shadow-blue-200 hover:bg-blue-700 transition-all flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95"><Plus className="w-5 h-5" /> Nuevo Préstamo</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayLoans.length === 0 ? (
            <div className="col-span-full py-32 text-center border-2 border-dashed rounded-[3rem] text-slate-300 flex flex-col items-center justify-center bg-white/50">
                <FileJson className="w-16 h-16 mb-4 text-slate-100" />
                <p className="font-black uppercase text-[11px] tracking-[0.2em] text-slate-400">No hay información en esta sección</p>
            </div>
          ) : (
            displayLoans.map((l) => (
              <div key={l.id} className="bg-white rounded-[2.5rem] border border-slate-100 p-7 shadow-sm hover:shadow-2xl transition-all relative overflow-hidden group">
                <div className="flex justify-between items-start mb-5">
                  <div className="max-w-[70%]">
                    <h3 className="font-black text-xl text-slate-900 leading-tight mb-1 truncate">{l.client}</h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase flex items-center"><Calendar className="w-3 h-3 mr-1.5 text-blue-500" /> {l.date}</p>
                  </div>
                  <span className={`text-[9px] font-black px-3 py-1.5 rounded-full border uppercase tracking-widest ${l.status === 'ACTIVO' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}>{l.status}</span>
                </div>
                
                <div className="mb-6 bg-slate-50 p-5 rounded-[1.5rem] border border-slate-100 shadow-inner">
                  <div className="flex justify-between text-[10px] font-black uppercase mb-2.5 text-slate-500"><span>Cobrado</span><span>{l.progress}%</span></div>
                  <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden shadow-sm"><div className={`h-full transition-all duration-1000 ${l.status === 'ACTIVO' ? 'bg-blue-600' : 'bg-emerald-500'}`} style={{ width: `${l.progress}%` }}></div></div>
                </div>

                <div className="flex justify-between mb-8 px-1">
                  <div><p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1.5">Total</p><p className="font-black text-slate-700 text-lg">{formatMoney(l.debt)}</p></div>
                  <div className="text-right"><p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1.5">Saldo</p><p className={`font-black text-2xl ${l.status === 'ACTIVO' ? 'text-blue-600' : 'text-slate-400'}`}>{formatMoney(l.remaining)}</p></div>
                </div>

                <div className="flex gap-2.5 relative">
                  {l.status === 'ACTIVO' ? (
                    <button onClick={() => { setCurrentLoan(l); setPaymentAmount(''); setShowPaymentModal(true); setActiveDropdown(null); }} className="flex-1 bg-slate-900 text-white py-4 rounded-[1.25rem] font-black text-[10px] uppercase tracking-widest hover:bg-black transition-all shadow-lg hover:shadow-slate-300">Abonar</button>
                  ) : (
                    <div className="flex-1 bg-slate-50 text-slate-400 py-4 rounded-[1.25rem] font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 border border-slate-100">Préstamo Cerrado</div>
                  )}
                  <button onClick={() => setActiveDropdown(activeDropdown === l.id ? null : l.id)} className="p-4 border border-slate-100 rounded-[1.25rem] text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-all"><MoreVertical className="w-5 h-5" /></button>
                  
                  {activeDropdown === l.id && (
                    <div className="absolute right-0 bottom-full mb-4 bg-white border border-slate-100 shadow-2xl rounded-[1.5rem] py-2 z-20 w-60 font-bold overflow-hidden animate-in fade-in slide-in-from-bottom-3">
                      <button onClick={() => { setCurrentLoan(l); setShowScheduleModal(true); setActiveDropdown(null); }} className="w-full text-left px-6 py-4 hover:bg-slate-50 text-slate-700 flex items-center gap-3 text-xs font-black uppercase border-b border-slate-50"><ListChecks className="w-4 h-4 text-blue-500" /> Plan Sugerido</button>
                      <button onClick={() => { openEdit(l); }} className="w-full text-left px-6 py-4 hover:bg-slate-50 text-slate-700 flex items-center gap-3 text-xs font-black uppercase border-b border-slate-50"><Edit className="w-4 h-4 text-amber-500" /> Editar Registro</button>
                      <button onClick={async () => { if(window.confirm("¿Seguro que desea eliminarlo permanentemente?")) await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'loans', l.id)); setActiveDropdown(null); }} className="w-full text-left px-6 py-4 hover:bg-red-50 text-red-600 flex items-center gap-3 text-xs font-black uppercase"><Trash2 className="w-4 h-4" /> Eliminar</button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </main>

      {/* MODAL PLAN DE PAGOS */}
      {showScheduleModal && currentLoan && (
        <div className="fixed inset-0 bg-slate-900/80 z-[100] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-white rounded-[3rem] w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 p-10 text-white flex justify-between items-center">
              <div><h2 className="text-2xl font-black uppercase tracking-widest">Calendario Sugerido</h2><p className="text-slate-400 font-bold mt-1">{currentLoan.client}</p></div>
              <button onClick={closeAllModals} className="p-2 hover:bg-slate-800 rounded-full transition-colors"><X className="w-6 h-6" /></button>
            </div>
            <div className="p-10 overflow-y-auto bg-[#f8fafc]" id="receipt-printable-area">
              <div className="space-y-4">
                {calculateSchedule(currentLoan).map((inst) => (
                  <div key={inst.num} className="bg-white p-6 rounded-[1.5rem] border border-slate-200 flex justify-between items-center shadow-sm">
                    <div className="flex items-center gap-5">
                      <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center font-black">{inst.num}</div>
                      <div><p className="font-black text-slate-400 uppercase text-[9px] tracking-widest mb-0.5">Fecha de Pago</p><p className="font-black text-slate-800 text-lg">{inst.date}</p></div>
                    </div>
                    <div className="text-right"><p className="font-black text-slate-400 uppercase text-[9px] mb-0.5">Cuota</p><p className="font-black text-slate-900 text-lg">{formatMoney(inst.amount)}</p></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-8 bg-white border-t flex gap-4">
              <button onClick={handleWhatsAppSchedule} className="flex-1 bg-[#25D366] text-white py-5 rounded-2xl font-black uppercase text-[11px] tracking-widest flex items-center justify-center gap-3 shadow-xl hover:bg-[#128c7e] transition-all"><MessageCircle className="w-5 h-5" /> Enviar Plan</button>
              <button onClick={() => window.print()} className="flex-1 bg-slate-100 py-5 rounded-2xl font-black uppercase text-[11px] tracking-widest flex items-center justify-center gap-3 text-slate-600 hover:bg-slate-200 transition-all"><Printer className="w-5 h-5" /> Imprimir</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDICIÓN */}
      {showEditModal && currentLoan && (
        <div className="fixed inset-0 bg-slate-900/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[2.5rem] w-full max-w-xl shadow-2xl p-10">
            <h2 className="text-2xl font-black mb-8 border-b pb-5 flex justify-between items-center text-amber-600 uppercase tracking-widest text-[11px]"><span className="flex items-center gap-3"><Edit className="w-5 h-5"/> Editar Registro Real</span><button onClick={closeAllModals}><X className="w-6 h-6" /></button></h2>
            <form onSubmit={handleSaveEdit} className="space-y-6">
              <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Nombre Completo</label><input type="text" required value={editForm.client} onChange={(e)=>setEditForm({...editForm, client: e.target.value})} className="w-full border-2 p-5 rounded-2xl font-bold bg-slate-50 outline-none focus:border-amber-400 transition-all"/></div>
              <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Teléfono</label><input type="text" required value={editForm.phone} onChange={(e)=>setEditForm({...editForm, phone: e.target.value})} className="w-full border-2 p-5 rounded-2xl font-bold bg-slate-50 outline-none focus:border-amber-400 transition-all"/></div>
              <div className="grid grid-cols-2 gap-6">
                <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Deuda Total ($)</label><input type="number" required value={editForm.debt} onChange={(e)=>setEditForm({...editForm, debt: e.target.value})} className="w-full border-2 p-5 rounded-2xl font-black bg-slate-50"/></div>
                <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Saldo Restante ($)</label><input type="number" required value={editForm.remaining} onChange={(e)=>setEditForm({...editForm, remaining: e.target.value})} className="w-full border-2 p-5 rounded-2xl font-black bg-slate-50 text-red-600"/></div>
              </div>
              <button type="submit" className="w-full bg-slate-900 text-white py-6 rounded-[1.5rem] font-black uppercase text-[11px] tracking-[0.2em] shadow-xl flex items-center justify-center gap-3 mt-4 hover:bg-black transition-all"><Save className="w-5 h-5" /> Guardar Cambios Manuales</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MIGRACIÓN / BACKUP */}
      {showMigrationModal && (
        <div className="fixed inset-0 bg-slate-900/80 z-[100] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-white rounded-[3rem] w-full max-w-2xl shadow-2xl p-10">
            <div className="flex justify-between items-center mb-8"><h2 className="text-2xl font-black uppercase tracking-widest text-slate-800">Restauración de Backup</h2><button onClick={closeAllModals}><X className="w-6 h-6" /></button></div>
            <p className="text-xs text-slate-500 mb-5 font-bold italic bg-amber-50 p-4 rounded-2xl border border-amber-100">⚠️ Advertencia: Pegar un backup nuevo agregará los datos a los existentes. Se recomienda usar solo para restaurar el sistema desde cero.</p>
            <textarea value={migrationText} onChange={(e) => setMigrationText(e.target.value)} className="w-full h-80 border-2 p-6 rounded-[2rem] bg-[#f8fafc] font-mono text-[10px] mb-8 outline-none focus:border-blue-500 shadow-inner" placeholder='Pegue aquí el contenido de su archivo .json...'></textarea>
            <button onClick={handleMigrateData} className="w-full bg-slate-900 text-white py-6 rounded-[1.5rem] font-black uppercase text-[11px] tracking-[0.3em] shadow-2xl hover:bg-black transition-all">Restaurar Información Ahora</button>
          </div>
        </div>
      )}

      {/* MODAL NUEVO PRÉSTAMO */}
      {showNewLoanModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[3rem] w-full max-w-xl shadow-2xl p-10 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-black mb-10 border-b pb-6 flex justify-between items-center uppercase tracking-widest text-[11px] text-slate-800">Nuevo Desembolso <button onClick={closeAllModals} className="hover:rotate-90 transition-all"><X className="w-6 h-6" /></button></h2>
            <datalist id="clientsList">{uniqueClients.map((c, i) => <option key={i} value={c.client} />)}</datalist>
            <form onSubmit={handleSaveNewLoan} className="space-y-7">
              <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1 tracking-widest">Nombre del Cliente</label><input list="clientsList" required value={newLoanForm.client} onChange={handleClientNameChange} className="w-full border-2 p-5 rounded-[1.5rem] outline-none font-bold bg-[#f8fafc] focus:border-blue-500 shadow-inner" placeholder="Escriba o busque..."/></div>
              <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1 tracking-widest">Número Telefónico</label><input type="text" required value={newLoanForm.phone} onChange={(e) => setNewLoanForm({...newLoanForm, phone: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] outline-none font-bold bg-[#f8fafc] shadow-inner" placeholder="Ej. 8091234567"/></div>
              <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1 tracking-widest">Capital a Entregar ($)</label><input type="number" required value={newLoanForm.capital} onChange={(e) => setNewLoanForm({...newLoanForm, capital: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-black text-3xl bg-[#f8fafc] text-slate-900 shadow-inner"/></div>
              
              <div className="grid grid-cols-2 gap-6">
                <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Cant. Cuotas</label><input type="number" required value={newLoanForm.installments} onChange={(e) => setNewLoanForm({...newLoanForm, installments: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-black bg-[#f8fafc] shadow-inner text-center"/></div>
                <div><label className="block font-black text-[10px] uppercase text-slate-400 mb-2 ml-1">Frecuencia</label><select value={newLoanForm.freqDays} onChange={(e) => setNewLoanForm({...newLoanForm, freqDays: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-bold bg-[#f8fafc] shadow-inner text-center outline-none"><option value="1">Diario</option><option value="7">Semanal</option><option value="15">Quincenal</option><option value="30">Mensual</option></select></div>
              </div>

              <div className="bg-slate-100 p-8 rounded-[2.5rem]">
                <div className="flex gap-10 mb-5 justify-center font-black text-[10px] uppercase tracking-widest">
                  <label className="flex items-center gap-3 cursor-pointer"><input type="radio" checked={newLoanForm.calcMethod === 'interes'} onChange={() => setNewLoanForm({...newLoanForm, calcMethod: 'interes'})} /> % Interés</label>
                  <label className="flex items-center gap-3 cursor-pointer"><input type="radio" checked={newLoanForm.calcMethod === 'fija'} onChange={() => setNewLoanForm({...newLoanForm, calcMethod: 'fija'})} /> $ Cuota Fija</label>
                </div>
                {newLoanForm.calcMethod === 'interes' ? (
                  <input type="number" placeholder="Ej. 13 (%)" required value={newLoanForm.interestRate} onChange={(e) => setNewLoanForm({...newLoanForm, interestRate: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-black text-center shadow-sm"/>
                ) : (
                  <input type="number" placeholder="Monto fijo cada pago ($)" required value={newLoanForm.fixedQuota} onChange={(e) => setNewLoanForm({...newLoanForm, fixedQuota: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-black text-center shadow-sm"/>
                )}
              </div>
              <button type="submit" className="w-full bg-blue-600 text-white py-6 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.3em] shadow-2xl hover:bg-blue-700 hover:scale-[1.01] active:scale-95 transition-all">Autorizar Desembolso</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PAGO Y RECIBO */}
      {showPaymentModal && currentLoan && (
        <div className="fixed inset-0 bg-slate-900/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[3rem] w-full max-w-sm p-10 shadow-2xl text-center text-slate-900 border border-slate-100">
            <h3 className="font-black uppercase text-[11px] text-slate-400 tracking-[0.4em] mb-10">Confirmar Abono</h3>
            <p className="font-black text-3xl mb-2 tracking-tight">{currentLoan.client}</p>
            <div className="bg-slate-50 p-8 rounded-[2rem] mb-10 border border-slate-100 shadow-inner"><p className="text-5xl font-black text-slate-900 tracking-tighter">{formatMoney(currentLoan.remaining)}</p><p className="text-[10px] font-black uppercase text-slate-400 mt-3 tracking-widest">Saldo Pendiente</p></div>
            <input type="number" step="any" required value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} className="w-full border-2 p-8 rounded-[2.5rem] text-6xl font-black text-center outline-none border-blue-100 focus:border-blue-500 mb-10 bg-blue-50/20 text-blue-600 shadow-inner" placeholder="0.00"/>
            <button onClick={handleProcessPayment} className="w-full bg-blue-600 text-white py-7 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.3em] shadow-2xl shadow-blue-200 hover:bg-blue-700 hover:translate-y-[-2px] transition-all">Procesar Cobro</button>
            <button onClick={closeAllModals} className="mt-8 text-slate-400 font-black text-[11px] uppercase tracking-[0.4em] w-full py-2 hover:text-slate-600 transition-colors">Cerrar</button>
          </div>
        </div>
      )}

      {showReceiptModal && (
        <div className="fixed inset-0 bg-slate-900/80 z-[100] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-white rounded-[4rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-14 text-center" id="receipt-printable-area">
              <div className="bg-slate-900 w-20 h-20 rounded-[2rem] flex items-center justify-center mx-auto mb-10 shadow-2xl"><PiggyBank className="w-10 h-10 text-white" /></div>
              <h2 className="text-3xl font-black mb-10 border-b-4 border-double pb-8 text-slate-900 tracking-tighter">PRESTAFÁCIL</h2>
              <p className="uppercase text-[10px] font-black tracking-[0.5em] text-slate-400 mb-3">Recibo Oficial</p>
              <h3 className="text-7xl font-black text-emerald-600 my-10 tracking-tighter">{formatMoney(paymentAmount)}</h3>
              <div className="space-y-1">
                <p className="font-black text-slate-900 text-2xl">{currentLoan?.client}</p>
                <p className="text-slate-400 text-[10px] font-black uppercase mt-2 tracking-widest">{new Date().toLocaleString()}</p>
              </div>
              <div className="bg-[#f8fafc] p-7 rounded-[2.5rem] mt-12 border border-slate-100 flex justify-between items-center shadow-inner"><span className="text-[11px] font-black uppercase text-slate-400 tracking-widest">Resta</span><span className="font-black text-slate-800 text-xl">{formatMoney(currentLoan?.remaining)}</span></div>
            </div>
            <div className="p-10 bg-[#f8fafc] space-y-4 border-t border-slate-100">
              <button onClick={handleWhatsAppShare} className="w-full bg-[#25D366] text-white py-6 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.2em] flex justify-center items-center gap-4 shadow-xl shadow-emerald-100 hover:bg-[#128c7e] transition-all"><MessageCircle className="w-6 h-6" /> Enviar WhatsApp</button>
              <button onClick={() => window.print()} className="w-full bg-white border-2 border-slate-200 text-slate-600 py-4 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"><Printer className="w-5 h-5" /> PDF / Recibo</button>
              <button onClick={closeAllModals} className="w-full bg-slate-900 text-white py-5 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.2em] mt-3">Finalizar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GESTIÓN DE CAJA */}
      {showCashModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-[3rem] w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 px-12 py-10 flex justify-between text-white font-black uppercase tracking-[0.4em] text-[11px] items-center"><h3>Control de Capital</h3><button onClick={closeAllModals} className="hover:rotate-90 transition-all"><X className="w-6 h-6" /></button></div>
            <div className="p-12 bg-[#f8fafc] flex-1 overflow-y-auto">
              <form onSubmit={handleSaveCashTransaction} className="bg-white p-10 rounded-[2.5rem] border border-slate-100 mb-10 shadow-sm">
                <div className="grid grid-cols-2 gap-8 mb-8 text-slate-900">
                  <div className="col-span-1"><label className="block font-black text-[10px] uppercase text-slate-400 mb-3 ml-1 tracking-widest">Operación</label><select value={cashForm.type} onChange={(e) => setCashForm({...cashForm, type: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-bold bg-[#f8fafc] outline-none focus:border-blue-300 transition-all cursor-pointer"><option value="INYECCION">Inyección (+)</option><option value="RETIRO">Retiro (-)</option></select></div>
                  <div className="col-span-1"><label className="block font-black text-[10px] uppercase text-slate-400 mb-3 ml-1 tracking-widest">Monto ($)</label><input type="number" step="any" placeholder="0.00" required value={cashForm.amount} onChange={(e) => setCashForm({...cashForm, amount: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-black text-2xl bg-[#f8fafc] outline-none focus:border-blue-300 transition-all shadow-inner"/></div>
                  <div className="col-span-2"><label className="block font-black text-[10px] uppercase text-slate-400 mb-3 ml-1 tracking-widest">Concepto / Motivo</label><input type="text" placeholder="Ej. Depósito capital o Retiro de ganancia" required value={cashForm.concept} onChange={(e) => setCashForm({...cashForm, concept: e.target.value})} className="w-full border-2 p-5 rounded-[1.5rem] font-bold bg-[#f8fafc] outline-none focus:border-blue-300 shadow-inner"/></div>
                </div>
                <button type="submit" className="w-full py-6 rounded-[2rem] text-white font-black uppercase text-[11px] tracking-[0.3em] bg-slate-900 hover:bg-black transition-all shadow-2xl">Confirmar Movimiento</button>
              </form>
              <div className="bg-white rounded-[2.5rem] border border-slate-100 overflow-hidden shadow-sm">
                <div className="p-8 bg-slate-50 border-b font-black text-[11px] uppercase text-slate-500 tracking-[0.2em]">Registro Histórico</div>
                <div className="divide-y divide-slate-100">
                  {transactions.length === 0 ? <p className="p-16 text-center text-slate-300 font-black uppercase text-[11px] tracking-[0.3em] italic">No hay registros aún</p> : transactions.map(t => (
                    <div key={t.id} className="p-8 flex justify-between items-center hover:bg-slate-50 transition-colors group">
                      <div className="flex items-center gap-6">
                        <div className={`p-4 rounded-[1.5rem] transition-all ${t.type === 'RETIRO' ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-500'}`}>{t.type === 'RETIRO' ? <ArrowUpRight className="w-6 h-6" /> : <ArrowDownRight className="w-6 h-6" />}</div>
                        <div><p className="font-black text-slate-800 text-sm mb-1">{t.concept}</p><p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">{new Date(t.date).toLocaleString()}</p></div>
                      </div>
                      <p className={`font-black text-xl tracking-tighter ${t.type === 'RETIRO' ? 'text-red-500' : 'text-emerald-500'}`}>{t.type === 'RETIRO' ? '-' : '+'}{formatMoney(t.amount)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}