import React, { useState, useMemo } from 'react';
import { Edit2, User, Phone, BookOpen, Hash, CreditCard, Trash2, Search, X } from 'lucide-react';
import { formatDate } from '../../../utils/dateUtils';

const STATUS_COLORS = {
  Full: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  Pending: 'bg-rose-50 text-[#E31C1C] border-rose-200',
};

function CourseCell({ courses }) {
  if (!courses || courses.length === 0) {
    return <span className="text-[10px] text-slate-400 font-semibold">—</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5 min-w-0">
      {courses.map(c => (
        <span key={c} className="text-[10px] font-black bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md break-words whitespace-normal leading-tight text-center max-w-full">
          {c}
        </span>
      ))}
    </div>
  );
}

const getActivityTime = (s) => new Date(s.updatedAt || s.createdAt || 0).getTime();

// Updated more than a minute after admission was created
const wasUpdated = (s) => s.updatedAt && s.createdAt &&
  new Date(s.updatedAt).getTime() - new Date(s.createdAt).getTime() > 60 * 1000;

export default function RegisteredStudents({ students, onEdit, onDelete, onAddStudent }) {
  const [searchQuery, setSearchQuery] = useState('');

  // Search by name, phone, enrollment no., course, father/husband name, email, centre reference.
  // Most recently created/updated students are shown first.
  const visibleStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const queryDigits = query.replace(/\D/g, '');
    const list = !query ? students : students.filter(s => {
      const text = [
        s.name, s.fullName, s.fatherHusbandName, s.email, s.enrollmentNo,
        s.centreReference, s.paymentStatus, ...(s.courses || [])
      ].filter(Boolean).join(' ').toLowerCase();
      if (text.includes(query)) return true;
      if (queryDigits.length >= 3) {
        const phones = `${s.contact || ''} ${s.alternateNumber || ''}`.replace(/\D/g, ' ');
        return phones.includes(queryDigits);
      }
      return false;
    });
    return [...list].sort((a, b) => getActivityTime(b) - getActivityTime(a));
  }, [students, searchQuery]);

  if (students.length === 0) {
    return (
      <div className="bg-white border border-[#E8E6E1] rounded-2xl p-16 text-center shadow-sm">
        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <User size={28} className="text-slate-400" />
        </div>
        <h3 className="text-sm font-black text-slate-700 mb-1">No Students Registered</h3>
        <p className="text-xs text-slate-400 font-semibold mb-6">Students submitted via the Admission Form will appear here.</p>
        {onAddStudent && (
          <button
            onClick={onAddStudent}
            className="bg-[#E31C1C] text-white text-[11px] font-black px-6 py-2.5 rounded-xl hover:bg-[#c01919] transition-colors shadow-sm"
          >
            Add New Student
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, phone number, enrollment no., course..."
            className="w-full bg-[#F0EEEA] hover:bg-[#E8E6E1]/70 focus:bg-white text-sm text-slate-800 pl-11 pr-10 py-2.5 rounded-xl border border-transparent focus:border-slate-300 focus:outline-none transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
        {searchQuery && (
          <span className="text-[11px] font-extrabold text-slate-500 shrink-0">
            {visibleStudents.length} result{visibleStudents.length !== 1 ? 's' : ''} found
          </span>
        )}
      </div>

    <div className="bg-white border border-[#E8E6E1] rounded-2xl shadow-sm overflow-hidden">
      {/* Table Header */}
      <div className="hidden lg:grid grid-cols-[2fr_1.2fr_2fr_1.4fr_1.2fr_160px] gap-4 px-6 py-3.5 bg-[#FAFAF9] border-b border-[#E8E6E1]">
        {[
          { icon: User, label: 'Student Name' },
          { icon: Phone, label: 'Contact' },
          { icon: BookOpen, label: 'Courses' },
          { icon: Hash, label: 'Enrollment No.' },
          { icon: CreditCard, label: 'Payment' },
          { icon: null, label: 'Actions' },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            {Icon && <Icon size={11} className="text-slate-400 shrink-0" />}
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">{label}</span>
          </div>
        ))}
      </div>

      {/* Rows */}
      <div className="divide-y divide-[#F0EEEA]">
        {visibleStudents.length === 0 && (
          <div className="py-16 text-center text-xs font-bold text-slate-400">
            No students match "{searchQuery}".
          </div>
        )}
        {/* Phone view: one card per student */}
        {visibleStudents.map((student) => (
          <div key={`m-${student.id}`} className="lg:hidden p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#E31C1C] text-white font-black text-sm flex items-center justify-center shrink-0">
                {student.name?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-slate-800 break-words">{student.name}</p>
                <div className="flex flex-wrap gap-x-3 text-xs font-semibold text-slate-600">
                  {student.contact ? <a href={`tel:${student.contact}`} className="hover:text-[#E31C1C]">{student.contact}</a> : <span>—</span>}
                  {student.alternateNumber && <span className="text-slate-400">{student.alternateNumber}</span>}
                </div>
                {student.centreReference && (
                  <p className="text-[10px] text-slate-400 font-semibold mt-0.5 break-words">Ref: {student.centreReference}</p>
                )}
              </div>
              <span className={`shrink-0 text-[10px] font-black border px-2.5 py-1 rounded-full ${STATUS_COLORS[student.paymentStatus] || STATUS_COLORS.Pending}`}>
                {student.paymentStatus}
              </span>
            </div>

            <CourseCell courses={student.courses || []} />

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-black text-slate-700 tracking-wider break-all">{student.enrollmentNo}</p>
                {wasUpdated(student) && (
                  <p className="text-[9px] font-black text-blue-600 uppercase tracking-wider mt-0.5">
                    Updated {formatDate(student.updatedAt)}
                  </p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => onEdit(student)}
                  className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 border border-[#E3E1DC] px-3 py-1.5 rounded-lg cursor-pointer bg-white"
                >
                  <Edit2 size={11} />
                  Edit
                </button>
                {onDelete && (
                  <button
                    onClick={() => onDelete(student.id)}
                    className="flex items-center gap-1.5 text-[11px] font-black text-slate-600 border border-[#E3E1DC] px-3 py-1.5 rounded-lg cursor-pointer bg-white"
                  >
                    <Trash2 size={11} />
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* Desktop/tablet view: table rows */}
        {visibleStudents.map((student) => (
          <div
            key={student.id}
            className="hidden lg:grid grid-cols-[2fr_1.2fr_2fr_1.4fr_1.2fr_160px] gap-4 px-6 py-4 hover:bg-[#FAFAF9] transition-colors group items-center"
          >
            {/* Name */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#E31C1C] text-white font-black text-xs flex items-center justify-center shrink-0">
                {student.name?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-black text-slate-800 truncate">{student.name}</span>
                {student.centreReference && (
                  <span className="text-[10px] text-slate-400 truncate font-semibold mt-0.5">Ref: {student.centreReference}</span>
                )}
                {wasUpdated(student) && (
                  <span
                    className="text-[9px] font-black text-blue-600 uppercase tracking-wider mt-0.5"
                    title={`Last updated: ${new Date(student.updatedAt).toLocaleString('en-IN')}`}
                  >
                    Updated {formatDate(student.updatedAt)}
                  </span>
                )}
              </div>
            </div>

            {/* Contact */}
            <div className="flex flex-col min-w-0">
              <div className="text-xs font-semibold text-slate-600 truncate">{student.contact || '—'}</div>
              {student.alternateNumber && (
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{student.alternateNumber}</div>
              )}
            </div>

            {/* Courses */}
            <CourseCell courses={student.courses || []} />

            {/* Enrollment No */}
            <div className="text-[11px] font-black text-slate-700 tracking-wider">{student.enrollmentNo}</div>

            {/* Payment Status */}
            <div>
              <span className={`text-[10px] font-black border px-2.5 py-1 rounded-full ${STATUS_COLORS[student.paymentStatus] || STATUS_COLORS.Pending}`}>
                {student.paymentStatus}
              </span>
            </div>

            {/* Actions */}
            <div>
              <div className="flex gap-2">
                <button
                  onClick={() => onEdit(student)}
                  className="flex items-center gap-1.5 text-[11px] font-black text-slate-500 hover:text-[#E31C1C] border border-[#E3E1DC] hover:border-[#E31C1C] px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                >
                  <Edit2 size={11} />
                  Edit
                </button>
                {onDelete && (
                  <button
                    onClick={() => onDelete(student.id)}
                    className="flex items-center gap-1.5 text-[11px] font-black text-slate-500 hover:text-[#E31C1C] border border-[#E3E1DC] hover:border-[#E31C1C] px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                  >
                    <Trash2 size={11} />
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="px-4 sm:px-6 py-3 bg-[#FAFAF9] border-t border-[#E8E6E1] flex items-center justify-between gap-3">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          {students.length} student{students.length !== 1 ? 's' : ''} registered
        </span>
        {onAddStudent && (
          <button
            onClick={onAddStudent}
            className="text-[10px] font-black bg-white border border-[#E3E1DC] text-slate-600 px-4 py-2 rounded-lg hover:border-slate-300 transition-colors shadow-sm"
          >
            + Add Student
          </button>
        )}
      </div>
    </div>
    </div>
  );
}
