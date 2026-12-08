import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  LayoutDashboard, Users, User, UserPlus, CreditCard, 
  History, FileText, Receipt, BarChart3, Activity, 
  Settings as SettingsIcon, ArrowLeft, Menu, X, DollarSign,
  KeyRound, Eye, EyeOff, CheckCircle2
} from 'lucide-react';
import { feesApi } from '../../../api/feesApi';

import Dashboard from './Dashboard';
import Students from './Students';
import StudentProfile from './StudentProfile';
import ManualEnrollment from './ManualEnrollment';
import Payments from './Payments';
import PaymentHistory from './PaymentHistory';
import Invoices from './Invoices';
import Receipts from './Receipts';
import Reports from './Reports';
import ActivityLogs from './ActivityLogs';
import Settings from './Settings';
import { SettingsProvider } from '../context/SettingsContext';

const FeesManagement = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Navigation state driven by URL search params
  const activeTab = searchParams.get('tab') || 'dashboard';
  const selectedStudentId = searchParams.get('studentId');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Change Fees Module Password modal state
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const openPwdModal = () => {
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setShowCurrentPwd(false);
    setShowNewPwd(false);
    setPwdError('');
    setPwdSuccess('');
    setShowPwdModal(true);
  };

  const handleChangeFeesPassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (!currentPwd.trim() || !newPwd.trim() || !confirmPwd.trim()) {
      setPwdError('Please fill in all password fields.');
      return;
    }
    if (newPwd.trim().length < 4) {
      setPwdError('New password must be at least 4 characters long.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('New password and confirm password do not match.');
      return;
    }

    setSavingPwd(true);
    try {
      const res = await feesApi.changeFeesPassword(currentPwd, newPwd);
      if (res?.success) {
        setPwdSuccess(res.message || 'Fees Management password updated successfully.');
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
      } else {
        setPwdError(res?.message || 'Failed to update password.');
      }
    } catch (err) {
      setPwdError(err.response?.data?.message || 'Failed to update password.');
    } finally {
      setSavingPwd(false);
    }
  };

  // Custom navigator wrapper
  const handleNavigate = (path) => {
    const params = new URLSearchParams(searchParams);
    if (path.includes('?')) {
      const [tab, query] = path.split('?');
      params.set('tab', tab);
      const queryParams = new URLSearchParams(query);
      for (const [key, value] of queryParams.entries()) {
        params.set(key, value);
      }
    } else {
      params.set('tab', path);
      if (path !== 'student-profile') {
        params.delete('studentId');
        params.delete('collect');
      }
    }
    setSearchParams(params);
  };

  const setSelectedStudentId = (id) => {
    const params = new URLSearchParams(searchParams);
    params.set('studentId', id);
    setSearchParams(params);
  };

  // Map subpages to their components
  const renderSubpage = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;
      case 'students':
        return <Students onNavigate={handleNavigate} setSelectedStudentId={setSelectedStudentId} />;
      case 'student-profile':
        return <StudentProfile studentId={selectedStudentId} onNavigate={handleNavigate} />;
      case 'enrollment':
        return <ManualEnrollment onNavigate={handleNavigate} />;
      case 'collect-payment':
        return <Payments studentId={selectedStudentId} onNavigate={handleNavigate} />;
      case 'payments-history':
        return <PaymentHistory />;
      case 'invoices':
        return <Invoices />;
      case 'receipts':
        return <Receipts />;
      case 'reports':
        return <Reports />;
      case 'activity-logs':
        return <ActivityLogs />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard onNavigate={setActiveTab} />;
    }
  };

  // Nav Items config
  const navItems = [
    { id: 'enrollment', name: 'Manual Enrollment', Icon: UserPlus },
    { id: 'dashboard', name: 'Dashboard', Icon: LayoutDashboard },
    { id: 'students', name: 'Students', Icon: Users },
    { id: 'payments-history', name: 'Payment History', Icon: History },
    { id: 'invoices', name: 'Invoices', Icon: FileText },
    { id: 'receipts', name: 'Receipts', Icon: Receipt },
    { id: 'reports', name: 'Reports', Icon: BarChart3 },
    { id: 'activity-logs', name: 'Activity Logs', Icon: Activity },
    { id: 'settings', name: 'Settings', Icon: SettingsIcon },
  ];

  return (
    <SettingsProvider>
      <div className="flex flex-col lg:flex-row min-h-[75vh] p-4 md:p-8 gap-6 text-slate-800 font-sans">
        
        {/* Mobile Drawer Trigger Bar */}
        <div className="lg:hidden flex items-center justify-between p-3.5 bg-white border border-[#EBEAE6] rounded-2xl shadow-xs w-full">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center">
              <DollarSign size={16} />
            </div>
            <span className="font-extrabold text-xs uppercase tracking-wider text-slate-800">Fees Module</span>
          </div>
          <button 
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 bg-[#FAF9F6] transition-all cursor-pointer"
          >
            <Menu size={18} />
          </button>
        </div>

        {/* LEFT MODULE SIDEBAR (Desktop) */}
        <aside className="hidden lg:flex flex-col gap-1 w-64 bg-white border border-[#EBEAE6] rounded-2xl p-3 shadow-xs shrink-0 self-start">
          
          {/* Module title header */}
          <div className="flex items-center gap-2.5 px-3 py-3 border-b border-[#FAF9F6] mb-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-orange-500/10">
              <DollarSign size={18} />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-slate-800 tracking-wide uppercase">Fees Accounts</h2>
              <p className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">JCMS ERP Portal</p>
            </div>
          </div>

          {/* Subpages links list */}
          <nav className="flex flex-col gap-1 flex-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    handleNavigate(item.id);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold transition-all border outline-none cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 border-amber-500 text-white shadow-sm shadow-amber-500/10'
                      : 'text-slate-500 hover:text-slate-700 bg-transparent border-transparent hover:bg-slate-50/70 hover:border-slate-200/60'
                  }`}
                >
                  <item.Icon size={15} />
                  <span style={{ 
                    fontWeight: item.id === 'enrollment' ? 900 : undefined,
                    fontSize: item.id === 'enrollment' ? '12.5px' : undefined
                  }}>
                    {item.name}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Divider, change password & back link */}
          <div className="border-t border-[#FAF9F6] pt-3 mt-3 space-y-1">
            <button
              type="button"
              onClick={openPwdModal}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold text-slate-600 hover:text-amber-700 bg-transparent border border-transparent hover:border-amber-200/70 hover:bg-amber-50/50 transition-all cursor-pointer"
            >
              <KeyRound size={15} />
              <span>Change Password</span>
            </button>
            <button
              onClick={() => navigate('/modules')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold text-slate-500 hover:text-brand-red bg-transparent border border-transparent hover:border-rose-100 hover:bg-rose-50/30 transition-all cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>Modules Dashboard</span>
            </button>
          </div>
        </aside>

        {/* MOBILE DRAWER OVERLAY */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/40 backdrop-blur-xs">
            <div className="relative w-64 bg-white h-full flex flex-col p-4 shadow-2xl animate-fade-in-left">
              {/* Close Button */}
              <button 
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>

              {/* Title */}
              <div className="flex items-center gap-2.5 pb-4 border-b border-[#FAF9F6] mb-4">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-orange-500/10">
                  <DollarSign size={16} />
                </div>
                <span className="font-extrabold text-xs uppercase tracking-wider text-slate-800">Fees Module</span>
              </div>

              {/* Menu List */}
              <nav className="flex flex-col gap-1 flex-1 overflow-y-auto pr-1">
                {navItems.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        handleNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold transition-all border outline-none cursor-pointer ${
                        isActive
                          ? 'bg-amber-500 border-amber-500 text-white'
                          : 'text-slate-500 hover:text-slate-700 bg-transparent border-transparent hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <item.Icon size={14} />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Change Password & Back to Modules */}
              <div className="border-t border-[#FAF9F6] pt-3 mt-auto space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openPwdModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold text-slate-600 hover:text-amber-700 bg-transparent border border-transparent hover:border-amber-200/70 hover:bg-amber-50/50 transition-all cursor-pointer"
                >
                  <KeyRound size={14} />
                  <span>Change Password</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/modules');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[11px] font-bold text-slate-500 hover:text-brand-red bg-transparent border border-transparent hover:border-rose-100 hover:bg-rose-50/30 transition-all cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Modules Dashboard</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RIGHT DISPLAY WINDOW: Renders the active subpage component */}
        <main className="flex-1 min-w-0 bg-transparent">
          {renderSubpage()}
        </main>

        {/* Change Fees Module Password Modal */}
        {showPwdModal && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowPwdModal(false);
            }}
          >
            <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-[#EBEAE6] relative p-6">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 p-1.5 rounded-full transition-colors cursor-pointer border-0"
              >
                <X size={16} />
              </button>

              <div className="w-11 h-11 bg-amber-50 rounded-2xl flex items-center justify-center mb-3.5 border border-amber-200/80">
                <KeyRound className="text-amber-600" size={20} />
              </div>

              <h3 className="text-lg font-black text-slate-800 tracking-tight">Change Fees Password</h3>
              <p className="text-xs font-medium text-slate-500 mt-1 mb-5">
                Update the security password for opening the Fees Management module only.
              </p>

              <form onSubmit={handleChangeFeesPassword} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Current Password</label>
                  <div className="relative">
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full bg-[#FAF9F6] border border-[#DEDCD8] rounded-xl px-3.5 py-2.5 pr-10 text-xs font-semibold text-slate-800 outline-none focus:border-amber-500 focus:bg-white transition-all"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPwd(!showCurrentPwd)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 border-0 bg-transparent cursor-pointer"
                    >
                      {showCurrentPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      placeholder="Minimum 4 characters"
                      className="w-full bg-[#FAF9F6] border border-[#DEDCD8] rounded-xl px-3.5 py-2.5 pr-10 text-xs font-semibold text-slate-800 outline-none focus:border-amber-500 focus:bg-white transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd(!showNewPwd)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 border-0 bg-transparent cursor-pointer"
                    >
                      {showNewPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Confirm New Password</label>
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full bg-[#FAF9F6] border border-[#DEDCD8] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-amber-500 focus:bg-white transition-all"
                  />
                </div>

                {pwdError && (
                  <p className="text-[#E31C1C] text-[11px] font-bold">{pwdError}</p>
                )}

                {pwdSuccess && (
                  <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-[11px] font-bold">
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{pwdSuccess}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPwdModal(false)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold py-2.5 cursor-pointer border-0 transition-colors"
                  >
                    {pwdSuccess ? 'Close' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingPwd}
                    className="flex-1 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold py-2.5 cursor-pointer border-0 transition-colors shadow-sm"
                  >
                    {savingPwd ? 'Saving...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </SettingsProvider>
  );
};

export default FeesManagement;
