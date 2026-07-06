/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Personnel, PersonnelStatus, MILITARY_RANKS, BRIGADE_UNITS, PLATOONS, STATUS_METADATA } from '../types';
import { getAllFromStore, addPersonnel, updatePersonnel, deletePersonnel, bulkUpdateStatus, bulkDeletePersonnel } from '../lib/db';
import { Search, Filter, Plus, Edit, Trash2, CreditCard, ChevronDown, CheckSquare, Square, Download, X, AlertTriangle, Users } from 'lucide-react';
import IdCardModal from './IdCardModal';

interface PersonnelViewProps {
  currentUser: { username: string; role: string };
}

export default function PersonnelView({ currentUser }: PersonnelViewProps) {
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterUnit, setFilterUnit] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Form Modal/Drawer State
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingPerson, setEditingPerson] = useState<Personnel | null>(null);

  // Form Fields
  const [militaryNumber, setMilitaryNumber] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [rank, setRank] = useState<string>(MILITARY_RANKS[0]);
  const [unit, setUnit] = useState<string>(BRIGADE_UNITS[0]);
  const [platoon, setPlatoon] = useState<string>('');
  const [status, setStatus] = useState<PersonnelStatus>('موجود');
  const [leaveBalance, setLeaveBalance] = useState<number>(30);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Bulk Actions
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkStatusOpen, setBulkStatusOpen] = useState<boolean>(false);

  // ID Card Modal
  const [activeCardPerson, setActiveCardPerson] = useState<Personnel | null>(null);

  const canEdit = currentUser.role === 'admin' || currentUser.role === 'editor';
  const isAdmin = currentUser.role === 'admin';

  // Load Personnel list
  const loadData = async () => {
    try {
      const data = await getAllFromStore<Personnel>('personnel');
      setPersonnel(data);
    } catch (err) {
      console.error('Failed to load personnel data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleDbChange = () => {
      loadData();
    };
    // Polling as reliable fallback for real-time Sync
    const timer = window.setInterval(loadData, 1500);
    return () => clearInterval(timer);
  }, []);

  // Filter and search logic
  const filteredPersonnel = personnel.filter(p => {
    const matchesSearch = p.fullName.includes(searchQuery) || p.militaryNumber.includes(searchQuery);
    const matchesUnit = filterUnit === 'all' || p.unit === filterUnit;
    const matchesStatus = filterStatus === 'all' || p.status === filterStatus;
    return matchesSearch && matchesUnit && matchesStatus;
  });

  // Handle Multi-Selection Checkboxes
  const handleSelectAll = () => {
    if (selectedIds.length === filteredPersonnel.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredPersonnel.map(p => p.id!).filter(Boolean));
    }
  };

  const handleSelectRow = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(selectedId => selectedId !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  // Open Form Drawer
  const handleOpenAddForm = () => {
    if (!canEdit) return;
    setEditingPerson(null);
    setMilitaryNumber('');
    setFullName('');
    setRank(MILITARY_RANKS[0]);
    setUnit(BRIGADE_UNITS[0]);
    setPlatoon('');
    setStatus('موجود');
    setLeaveBalance(30);
    setNotes('');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleOpenEditForm = (p: Personnel) => {
    if (!canEdit) return;
    setEditingPerson(p);
    setMilitaryNumber(p.militaryNumber);
    setFullName(p.fullName);
    setRank(p.rank);
    setUnit(p.unit);
    setPlatoon(p.platoon || '');
    setStatus(p.status);
    setLeaveBalance(p.leaveBalance);
    setNotes(p.notes || '');
    setFormError('');
    setIsFormOpen(true);
  };

  // Save Form Handler
  const handleSavePersonnel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!militaryNumber.trim() || !fullName.trim()) {
      setFormError('يرجى ملء جميع الحقول الإلزامية (الرقم العسكري والاسم الكامل).');
      return;
    }

    // Check military number uniqueness
    const duplicate = personnel.find(p => p.militaryNumber === militaryNumber && (!editingPerson || p.id !== editingPerson.id));
    if (duplicate) {
      setFormError('الرقم العسكري المدخل مسجل بالفعل لفرد آخر!');
      return;
    }

    // Command Staff cannot have a platoon
    const finalPlatoon = unit === 'هيئة القيادة' ? undefined : (platoon || undefined);

    const personData: Personnel = {
      ...(editingPerson && { id: editingPerson.id }),
      militaryNumber: militaryNumber.trim(),
      fullName: fullName.trim(),
      rank,
      unit,
      platoon: finalPlatoon,
      status,
      leaveBalance: Number(leaveBalance) || 30,
      notes: notes.trim() || undefined
    };

    try {
      if (editingPerson) {
        await updatePersonnel(personData, currentUser.username);
      } else {
        await addPersonnel(personData, currentUser.username);
      }
      setIsFormOpen(false);
      loadData();
    } catch (err: any) {
      setFormError('فشل حفظ البيانات: ' + err.message);
    }
  };

  // Delete Individual Handler
  const handleDeletePerson = async (id: number) => {
    if (!canEdit) return;
    if (confirm('هل أنت متأكد من حذف هذا الفرد؟ سيؤدي ذلك لحذف كافة إجازاته وتحضيراته اليومية بشكل نهائي!')) {
      try {
        await deletePersonnel(id, currentUser.username);
        setSelectedIds(selectedIds.filter(selectedId => selectedId !== id));
        loadData();
      } catch (err: any) {
        alert('فشل عملية الحذف: ' + err.message);
      }
    }
  };

  // Bulk Status Change
  const handleBulkStatusChange = async (newStatus: PersonnelStatus) => {
    if (!canEdit || selectedIds.length === 0) return;
    try {
      await bulkUpdateStatus(selectedIds, newStatus, currentUser.username);
      setBulkStatusOpen(false);
      setSelectedIds([]);
      loadData();
    } catch (err: any) {
      alert('فشل التعديل الجماعي: ' + err.message);
    }
  };

  // Bulk Delete
  const handleBulkDelete = async () => {
    if (!canEdit || selectedIds.length === 0) return;
    if (confirm(`هل أنت متأكد من حذف عدد (${selectedIds.length}) أفراد محددين نهائياً مع كافة سجلاتهم المتصلة؟`)) {
      try {
        await bulkDeletePersonnel(selectedIds, currentUser.username);
        setSelectedIds([]);
        loadData();
      } catch (err: any) {
        alert('فشل الحذف الجماعي: ' + err.message);
      }
    }
  };

  // Export CSV Helper with UTF-8 BOM to display Arabic perfectly in MS Excel
  const handleExportCSV = () => {
    let csvContent = '\uFEFF'; // UTF-8 BOM
    csvContent += 'الرقم العسكري,الرتبة,الاسم الكامل,الوحدة,الفصيل,الحالة الحالية,رصيد الإجازات المتبقي,ملاحظات\n';

    filteredPersonnel.forEach(p => {
      const row = [
        p.militaryNumber,
        p.rank,
        p.fullName,
        p.unit,
        p.platoon || 'بلا فصيل (هيئة قيادة)',
        p.status,
        p.leaveBalance,
        p.notes || ''
      ].map(field => `"${String(field).replace(/"/g, '""')}"`).join(',');
      csvContent += row + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `كشف_القوة_البشرية_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div id="personnel-view-container" className="space-y-3.5">
      {/* 📊 Database Analytics Dashboard - Compact & Premium */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-150 dark:border-slate-800/80 shadow-2xs flex items-center gap-2.5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-850">
            <Users className="w-5 h-5" />
          </div>
          <div className="truncate">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block leading-tight">إجمالي القوة المسجلة</span>
            <span className="text-xs font-black text-slate-800 dark:text-slate-100 font-mono leading-none mt-1 inline-block">
              {personnel.length} <span className="text-[10px] font-extrabold text-slate-400">فرد</span>
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-150 dark:border-slate-800/80 shadow-2xs flex items-center gap-2.5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-100/50 dark:border-emerald-900/20">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </div>
          <div className="truncate">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block leading-tight">المتواجدون بالخدمة</span>
            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 font-mono leading-none mt-1 inline-block">
              {personnel.filter(p => p.status === 'موجود').length} <span className="text-[10px] font-extrabold text-slate-400">فرد</span>
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-150 dark:border-slate-800/80 shadow-2xs flex items-center gap-2.5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-100/50 dark:border-blue-900/20">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
          </div>
          <div className="truncate">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block leading-tight">المقيدون في إجازة</span>
            <span className="text-xs font-black text-blue-600 dark:text-blue-400 font-mono leading-none mt-1 inline-block">
              {personnel.filter(p => p.status === 'إجازة').length} <span className="text-[10px] font-extrabold text-slate-400">فرد</span>
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-150 dark:border-slate-800/80 shadow-2xs flex items-center gap-2.5 transition-all hover:border-slate-300 dark:hover:border-slate-700 col-span-2 lg:col-span-1">
          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-100/50 dark:border-amber-900/20">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          </div>
          <div className="truncate">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block leading-tight">غياب وإذن وحالات أخرى</span>
            <span className="text-xs font-black text-amber-600 dark:text-amber-400 font-mono leading-none mt-1 inline-block">
              {personnel.filter(p => p.status !== 'موجود' && p.status !== 'إجازة').length} <span className="text-[10px] font-extrabold text-slate-400">فرد</span>
            </span>
          </div>
        </div>
      </div>

      {/* Action & Filter bar - Compact & Mobile Optimized */}
      <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-150 dark:border-slate-800/80 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                id="search-input"
                type="text"
                placeholder="ابحث بالاسم أو الرقم العسكري..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-800 dark:text-slate-100 transition-all placeholder:text-slate-400"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Unit filter */}
            <div className="relative">
              <select
                id="unit-filter"
                value={filterUnit}
                onChange={(e) => setFilterUnit(e.target.value)}
                className="w-full appearance-none pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
              >
                <option value="all">كافة الوحدات</option>
                {BRIGADE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
              <ChevronDown className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>

            {/* Status Dropdown - kept as fallback & visual label */}
            <div className="relative block sm:hidden">
              <select
                id="status-filter"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full appearance-none pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
              >
                <option value="all">كافة الحالات</option>
                <option value="موجود">موجود</option>
                <option value="إجازة">إجازة</option>
                <option value="غياب">غياب</option>
                <option value="مريض">مريض</option>
                <option value="إذن">إذن</option>
              </select>
              <ChevronDown className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end lg:self-auto">
            {/* CSV export */}
            <button
              id="csv-export-btn"
              onClick={handleExportCSV}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 bg-slate-50 hover:bg-slate-100 dark:bg-slate-850 dark:hover:bg-slate-800 border border-slate-250 dark:border-slate-850 rounded-xl cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تصدير CSV</span>
              <span className="sm:hidden">تصدير</span>
            </button>

            {/* Add member button */}
            {canEdit && (
              <button
                id="add-member-btn"
                onClick={handleOpenAddForm}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-white bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 rounded-xl shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة فرد</span>
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Interactive Filter Chips - Extremely professional and helpful */}
        <div className="hidden sm:flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-850 pt-2 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 ml-2 whitespace-nowrap">تصفية سريعة حسب الحالة:</span>
          {[
            { value: 'all', label: 'كافة القوة البشرية', count: personnel.length },
            { value: 'موجود', label: 'موجودون بالتحضير', count: personnel.filter(p => p.status === 'موجود').length },
            { value: 'إجازة', label: 'إجازات رسمية', count: personnel.filter(p => p.status === 'إجازة').length },
            { value: 'غياب', label: 'غياب مسجل', count: personnel.filter(p => p.status === 'غياب').length },
            { value: 'مريض', label: 'مريض بتقرير', count: personnel.filter(p => p.status === 'مريض').length },
            { value: 'إذن', label: 'مأذون مؤقت', count: personnel.filter(p => p.status === 'إذن').length },
          ].map((chip) => {
            const isSelected = filterStatus === chip.value;
            return (
              <button
                key={chip.value}
                onClick={() => setFilterStatus(chip.value)}
                className={`px-3 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected 
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-900/40 font-black' 
                    : 'bg-slate-50 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850'
                }`}
              >
                <span>{chip.label}</span>
                <span className={`text-[9px] font-black px-1.5 py-0.2 rounded-full font-mono ${
                  isSelected ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400' : 'bg-slate-200/60 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                }`}>
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bulk actions float panel */}
      {selectedIds.length > 0 && (
        <div id="bulk-actions-panel" className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-amber-50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200 dark:border-amber-900/40 text-slate-800 dark:text-slate-200 animate-fadeIn">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-500" />
            <span>تم تحديد عدد ({selectedIds.length}) أفراد من القوة البشرية</span>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end relative">
            <span className="text-xs text-slate-400 ml-1">إجراء جماعي:</span>
            
            {/* Bulk status update dropdown */}
            <div className="relative">
              <button
                id="bulk-status-trigger"
                onClick={() => setBulkStatusOpen(!bulkStatusOpen)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
              >
                تغيير الحالة جماعياً
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {bulkStatusOpen && (
                <div id="bulk-status-menu" className="absolute left-0 bottom-full mb-2 z-20 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-1.5 flex flex-col gap-1">
                  {(['موجود', 'إجازة', 'غياب', 'مريض', 'إذن'] as PersonnelStatus[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => handleBulkStatusChange(st)}
                      className="w-full text-right px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bulk delete */}
            {canEdit && (
              <button
                id="bulk-delete-btn"
                onClick={handleBulkDelete}
                className="px-3 py-1.5 bg-red-550 hover:bg-red-650 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1 shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف المحدد
              </button>
            )}

            <button
              id="cancel-bulk-selection"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 px-2 py-1.5"
            >
              إلغاء التحديد
            </button>
          </div>
        </div>
      )}

      {/* Main Personnel Table card (Hidden on mobile, visible on desktop) */}
      <div className="hidden md:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-150 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold">
                <th className="py-4 px-4 w-12 text-center">
                  <button
                    id="select-all-btn"
                    onClick={handleSelectAll}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer inline-flex items-center justify-center"
                  >
                    {selectedIds.length === filteredPersonnel.length && filteredPersonnel.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-4 px-4">الرقم العسكري</th>
                <th className="py-4 px-4">الرتبة</th>
                <th className="py-4 px-4">الاسم الكامل</th>
                <th className="py-4 px-4">الوحدة / السرية</th>
                <th className="py-4 px-4">الفصيل</th>
                <th className="py-4 px-4">الحالة</th>
                <th className="py-4 px-4 text-center">رصيد الإجازات</th>
                <th className="py-4 px-4 w-32 text-left">التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-sm">
              {filteredPersonnel.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <Search className="w-10 h-10 mx-auto stroke-1 mb-2" />
                    <p className="text-sm font-semibold">لا يوجد نتائج تطابق معايير البحث والفلترة</p>
                  </td>
                </tr>
              ) : (
                filteredPersonnel.map((p) => {
                  const statusMeta = STATUS_METADATA[p.status];
                  const isRowSelected = selectedIds.includes(p.id!);

                  return (
                    <tr 
                      key={p.id} 
                      className={`hover:bg-slate-50/50 dark:hover:bg-slate-850/10 transition-colors ${
                        isRowSelected ? 'bg-amber-500/5 dark:bg-amber-500/[0.03]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <button
                          id={`select-row-${p.id}`}
                          onClick={() => handleSelectRow(p.id!)}
                          className="p-1 text-slate-400 hover:text-amber-500 rounded-md cursor-pointer inline-flex items-center justify-center"
                        >
                          {isRowSelected ? (
                            <CheckSquare className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-600 dark:text-slate-400">
                        {p.militaryNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                        {p.rank}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-slate-100">{p.fullName}</div>
                        {p.notes && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5 max-w-xs truncate">
                            {p.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-medium">
                        {p.unit}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {p.platoon || <span className="text-slate-300 dark:text-slate-700">—</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-1 text-xs font-bold rounded-lg ${statusMeta.bg} ${statusMeta.text}`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-current ml-1.5"></span>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-slate-700 dark:text-slate-300">
                        مفتوح
                      </td>
                      <td className="py-3 px-4 text-left">
                        <div className="flex items-center justify-start gap-1">
                          {/* ID Card */}
                          <button
                            id={`id-card-btn-${p.id}`}
                            onClick={() => setActiveCardPerson(p)}
                            title="عرض بطاقة الهوية"
                            className="p-1.5 text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                          >
                            <CreditCard className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          {canEdit && (
                            <button
                              id={`edit-btn-${p.id}`}
                              onClick={() => handleOpenEditForm(p)}
                              title="تعديل البيانات"
                              className="p-1.5 text-slate-500 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete */}
                          {canEdit && (
                            <button
                              id={`delete-btn-${p.id}`}
                              onClick={() => handleDeletePerson(p.id!)}
                              title="حذف الفرد"
                              className="p-1.5 text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Personnel Cards (Hidden on desktop, visible on mobile) */}
      <div className="md:hidden space-y-3.5">
        {filteredPersonnel.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-150 dark:border-slate-800 text-center text-slate-400 dark:text-slate-500">
            <Search className="w-10 h-10 mx-auto stroke-1 mb-2" />
            <p className="text-sm font-semibold">لا يوجد نتائج تطابق معايير البحث والفلترة</p>
          </div>
        ) : (
          filteredPersonnel.map((p) => {
            const statusMeta = STATUS_METADATA[p.status];
            const isRowSelected = selectedIds.includes(p.id!);

            return (
              <div 
                key={p.id} 
                className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all p-4 relative ${
                  isRowSelected 
                    ? 'border-amber-500 bg-amber-500/[0.02] dark:bg-amber-550/[0.01]' 
                    : 'border-slate-150 dark:border-slate-800/80 shadow-xs'
                }`}
              >
                {/* Top header of card: Checkbox & Status & Military Number */}
                <div className="flex justify-between items-center gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <button
                      id={`select-card-row-${p.id}`}
                      onClick={() => handleSelectRow(p.id!)}
                      className="p-1 text-slate-400 hover:text-amber-500 rounded-md cursor-pointer inline-flex items-center justify-center shrink-0"
                    >
                      {isRowSelected ? (
                        <CheckSquare className="w-4.5 h-4.5 text-amber-500" />
                      ) : (
                        <Square className="w-4.5 h-4.5" />
                      )}
                    </button>
                    <div>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 font-bold font-mono">#{p.militaryNumber}</span>
                    </div>
                  </div>
                  
                  <span className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-lg ${statusMeta.bg} ${statusMeta.text}`}>
                    <span className="w-1 h-1 rounded-full bg-current ml-1"></span>
                    {statusMeta.label}
                  </span>
                </div>

                {/* Main info */}
                <div className="space-y-1 mb-3">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">{p.rank} /</span>
                    <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">{p.fullName}</h4>
                  </div>
                  
                  {p.notes && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-normal max-w-full">
                      {p.notes}
                    </p>
                  )}
                </div>

                {/* Grid details */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-b border-slate-100 dark:border-slate-800/80 py-2.5 my-2.5 text-xs">
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px] mb-0.5">الوحدة / السرية</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">{p.unit}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px] mb-0.5">الفصيل</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">{p.platoon || '—'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px] mb-0.5">رصيد الإجازات المتبقي</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">مفتوح</span>
                  </div>
                </div>

                {/* Actions bottom bar */}
                <div className="flex items-center justify-between mt-2 pt-1">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">إدارة الملف</span>
                  
                  <div className="flex items-center gap-1">
                    {/* ID Card */}
                    <button
                      id={`id-card-btn-mobile-${p.id}`}
                      onClick={() => setActiveCardPerson(p)}
                      title="عرض بطاقة الهوية"
                      className="p-1.5 text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                    </button>

                    {/* Edit */}
                    {canEdit && (
                      <button
                        id={`edit-btn-mobile-${p.id}`}
                        onClick={() => handleOpenEditForm(p)}
                        title="تعديل البيانات"
                        className="p-1.5 text-slate-500 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}

                    {/* Delete */}
                    {canEdit && (
                      <button
                        id={`delete-btn-mobile-${p.id}`}
                        onClick={() => handleDeletePerson(p.id!)}
                        title="حذف الفرد"
                        className="p-1.5 text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Slide-over Form Drawer (Add/Edit) */}
      {isFormOpen && (
        <div id="personnel-form-backdrop" className="fixed inset-0 z-45 flex items-center justify-end bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="w-full max-w-md h-full bg-white dark:bg-slate-900 shadow-2xl border-r border-slate-100 dark:border-slate-800 flex flex-col rounded-2xl md:rounded-r-none md:rounded-l-2xl overflow-hidden transform transition-transform duration-300">
            {/* Form Header */}
            <div className="px-6 py-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">
                  {editingPerson ? 'تعديل بيانات فرد عسكري' : 'تسجيل فرد عسكري جديد'}
                </h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                  اللواء 43 عمالقة - قسم شؤون القوة البشرية
                </p>
              </div>
              <button
                id="close-form-btn"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-850 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Fields container */}
            <form id="personnel-form" onSubmit={handleSavePersonnel} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Military Number */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الرقم العسكري *</label>
                <input
                  id="form-military-number"
                  type="text"
                  required
                  placeholder="مثال: 1001"
                  value={militaryNumber}
                  onChange={(e) => setMilitaryNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الاسم الكامل للفرد *</label>
                <input
                  id="form-full-name"
                  type="text"
                  required
                  placeholder="الاسم الرباعي الكامل..."
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              {/* Rank */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الرتبة العسكرية</label>
                <div className="relative">
                  <select
                    id="form-rank"
                    value={rank}
                    onChange={(e) => setRank(e.target.value)}
                    className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
                  >
                    {MILITARY_RANKS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Unit / Company */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الوحدة / السرية</label>
                <div className="relative">
                  <select
                    id="form-unit"
                    value={unit}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      if (e.target.value === 'هيئة القيادة') {
                        setPlatoon('');
                      } else if (!platoon) {
                        setPlatoon(PLATOONS[0]);
                      }
                    }}
                    className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
                  >
                    {BRIGADE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Platoon (Conditional - Only for Companies) */}
              {unit !== 'هيئة القيادة' && (
                <div className="space-y-1.5 animate-slideDown">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الفصيل عسكري *</label>
                  <div className="relative">
                    <select
                      id="form-platoon"
                      value={platoon || PLATOONS[0]}
                      onChange={(e) => setPlatoon(e.target.value)}
                      required
                      className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
                    >
                      {PLATOONS.map(pl => <option key={pl} value={pl}>{pl}</option>)}
                    </select>
                    <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Status */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">الحالة الأولية</label>
                <div className="relative">
                  <select
                    id="form-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PersonnelStatus)}
                    className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 cursor-pointer"
                  >
                    <option value="موجود">موجود</option>
                    <option value="إجازة">إجازة</option>
                    <option value="غياب">غياب</option>
                    <option value="مريض">مريض</option>
                    <option value="إذن">إذن</option>
                  </select>
                  <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* Leave balance */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">رصيد الإجازات السنوية</label>
                <div className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 select-none">
                  مفتوح (غير محدود)
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">ملاحظات إضافية (أختياري)</label>
                <textarea
                  id="form-notes"
                  placeholder="أية ملاحظات بخصوص الحالة الصحية أو المهام..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-amber-500 resize-none"
                />
              </div>
            </form>

            {/* Form Footer */}
            <div className="px-6 py-4 border-t border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex gap-3 justify-end">
              <button
                id="cancel-form-btn"
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                id="submit-form-btn"
                onClick={handleSavePersonnel}
                className="px-5 py-2 bg-slate-850 hover:bg-slate-750 dark:bg-amber-600 dark:hover:bg-amber-500 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer"
              >
                {editingPerson ? 'حفظ التعديلات' : 'تسجيل وإضافة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Military ID Card Modal Overlay */}
      {activeCardPerson && (
        <IdCardModal
          personnel={activeCardPerson}
          onClose={() => setActiveCardPerson(null)}
        />
      )}
    </div>
  );
}
