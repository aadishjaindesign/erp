const Employee = require('../../models/Employee');
const Department = require('../../models/Department');
const Notification = require('../../models/Notification');
const Attendance = require('../../models/Attendance');
const Holiday = require('../../models/Holiday');

const getIstTodayBoundaries = (dateInput = new Date()) => {
  const d = new Date(dateInput);
  const istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  const startOfDayIst = new Date(istTime);
  startOfDayIst.setUTCHours(0, 0, 0, 0);
  const start = new Date(startOfDayIst.getTime() - (5.5 * 60 * 60 * 1000));
  const end = new Date(start.getTime() + (24 * 60 * 60 * 1000) - 1);
  return { start, end };
};

// @desc    Get pending employee approvals
// @route   GET /api/admin/employees/pending
// @access  Private (Admin only)
exports.getPendingEmployees = async (req, res, next) => {
  try {
    const pending = await Employee.find({ status: 'pending' });
    return res.status(200).json({ success: true, pending });
  } catch (err) {
    next(err);
  }
};

// @desc    Approve employee status
// @route   POST /api/admin/employees/:id/approve
// @access  Private (Admin only)
exports.approveEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    employee.status = 'approved';
    await employee.save();

    // Create notification for employee
    try {
      await Notification.create({
        recipient: employee._id,
        targetUser: employee._id,
        senderName: 'System Admin',
        title: 'Account Approved',
        message: 'Your employee registration has been approved.',
        type: 'ACCOUNT_APPROVED',
        module: 'Attendance',
        priority: 'HIGH'
      });
    } catch (notifErr) {
      console.warn('Failed to dispatch employee approval notification:', notifErr.message);
    }

    return res.status(200).json({ success: true, message: 'Employee approved successfully.', employee });
  } catch (err) {
    next(err);
  }
};

// @desc    Reject/Delete pending employee
// @route   POST /api/admin/employees/:id/reject
// @access  Private (Admin only)
exports.rejectEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    // Create rejection notification for the employee
    try {
      await Notification.create({
        recipient: employee._id,
        targetUser: employee._id,
        senderName: 'System Admin',
        title: 'Account Rejected',
        message: 'Your employee registration request has been rejected.',
        type: 'ACCOUNT_REJECTED',
        module: 'Attendance',
        priority: 'HIGH'
      });
    } catch (notifErr) {
      console.warn('Failed to dispatch employee rejection notification:', notifErr.message);
    }

    await Employee.findByIdAndDelete(req.params.id);

    return res.status(200).json({ success: true, message: 'Employee registration rejected and removed.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all active employees
// @route   GET /api/admin/employees
// @access  Private (Admin only)
exports.getActiveEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find({ status: { $ne: 'pending' } }).lean();
    return res.status(200).json({ success: true, employees });
  } catch (err) {
    next(err);
  }
};

// @desc    Get list of departments
// @route   GET /api/admin/departments
// @access  Public
exports.getDepartments = async (req, res, next) => {
  try {
    const departments = await Department.find();
    return res.status(200).json({ success: true, departments });
  } catch (err) {
    next(err);
  }
};

// @desc    Create a new employee profile directly
// @route   POST /api/admin/employees/create
// @access  Private (Admin only)
exports.createEmployee = async (req, res, next) => {
  try {
    const { name, lastName, email, phone, department, designation, password } = req.body;

    if (!name || !lastName || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide all required fields.' });
    }

    const cleanEmail = email.trim().toLowerCase();

    const employeeExists = await Employee.findOne({ email: cleanEmail });
    if (employeeExists) {
      return res.status(400).json({ success: false, message: 'An employee with this email already exists.' });
    }

    const employee = await Employee.create({
      name,
      lastName,
      email: cleanEmail,
      phone,
      department: department || '',
      designation: designation || 'Employee',
      password,
      status: 'active' // Direct admin creation is active by default
    });

    return res.status(201).json({
      success: true,
      message: 'Employee profile created successfully.',
      employee
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update employee status (active/suspended/etc)
// @route   PUT /api/admin/employees/:id/status
// @access  Private (Admin only)
exports.updateEmployeeStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required' });
    }

    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    employee.status = status;
    await employee.save();

    return res.status(200).json({ success: true, message: `Employee status updated to ${status}.`, employee });
  } catch (err) {
    next(err);
  }
};

// @desc    Update employee profile details by Admin
// @route   PUT /api/admin/employees/:id
// @access  Private (Admin only)
exports.updateEmployeeProfileByAdmin = async (req, res, next) => {
  try {
    const { name, lastName, email, phone, department, designation, password, profilePicture } = req.body;
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    if (email) {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail !== employee.email) {
        const emailExists = await Employee.findOne({ email: cleanEmail });
        if (emailExists) {
          return res.status(400).json({ success: false, message: 'An employee with this email already exists.' });
        }
        employee.email = cleanEmail;
      }
    }

    if (name) employee.name = name;
    if (lastName) employee.lastName = lastName;
    if (phone !== undefined) employee.phone = phone;
    if (department !== undefined) employee.department = department;
    if (designation !== undefined) employee.designation = designation;
    if (profilePicture !== undefined) employee.profilePicture = profilePicture;
    if (password) {
      employee.password = password; // pre-save hook will hash it automatically
    }

    await employee.save();

    // Create notification for employee
    await Notification.create({
      recipient: employee._id,
      senderName: 'Admin',
      message: 'Your profile details have been updated by the Admin.',
      type: 'profile_update'
    });

    return res.status(200).json({
      success: true,
      message: 'Employee profile updated successfully by admin.',
      employee
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get admin notifications
// @route   GET /api/admin/notifications
// @access  Private (Admin only)
exports.getAdminNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({ isAdmin: true }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, notifications });
  } catch (err) {
    next(err);
  }
};

// @desc    Mark admin notifications as read
// @route   PUT /api/admin/notifications/read
// @access  Private (Admin only)
exports.markAdminNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ isAdmin: true, isRead: false }, { isRead: true });
    return res.status(200).json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Get monthly attendance report for an employee
// @route   GET /api/admin/attendance/report
// @access  Private (Admin only)
exports.getEmployeeMonthlyReport = async (req, res, next) => {
  try {
    const { employeeId, year, month } = req.query;
    if (!employeeId || !year || !month) {
      return res.status(400).json({ success: false, message: 'Please provide employeeId, year, and month.' });
    }

    const yr = parseInt(year);
    const mn = parseInt(month); // 1-indexed

    // Calculate dates in UTC/Local correctly for range
    const startDate = new Date(yr, mn - 1, 1);
    const endDate = new Date(yr, mn, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(yr, mn, 0).getDate();

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    const attendanceRecords = await Attendance.find({
      employee: employeeId,
      date: { $gte: startDate, $lte: endDate }
    }).sort({ date: 1 });

    const Holiday = require('../../models/Holiday');
    const holidays = await Holiday.find({
      date: { $gte: startDate, $lte: endDate }
    });

    const Leave = require('../../models/Leave');
    const approvedLeaves = await Leave.find({
      employee: employeeId,
      status: 'Approved',
      startDate: { $lte: endDate },
      endDate: { $gte: startDate }
    });

    const joiningDate = employee.dateOfJoining || employee.createdAt || new Date();
    const joiningDayStart = new Date(joiningDate);
    joiningDayStart.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const Settings = require('../../models/Settings');
    const settings = await Settings.findOne();
    const attendanceSettings = settings?.attendance || {
      officeStartTime: '10:00',
      officeEndTime: '18:00',
      lateThresholdTime: '10:15',
      halfDayThresholdHours: 4.0,
      monthlyPaidLeavesQuota: 2
    };

    let presentCount = 0;
    let halfDayCount = 0;
    let lateCount = 0;
    let paidLeaveCount = 0;
    let unpaidLeaveCount = 0;
    let holidayCount = 0;
    let absentCount = 0;
    let weekendCount = 0;
    let missingPunchOutCount = 0;

    const report = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const currentDate = new Date(yr, mn - 1, day);
      currentDate.setHours(12, 0, 0, 0);
      
      // Find matching attendance log
      const record = attendanceRecords.find(r => {
        const d = new Date(r.date);
        const dIst = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
        return dIst.getUTCFullYear() === currentDate.getFullYear() &&
               dIst.getUTCMonth() === currentDate.getMonth() &&
               dIst.getUTCDate() === currentDate.getDate();
      });

      const dayOfWeek = currentDate.getDay();
      const isWeekend = dayOfWeek === 0; // Only Sunday is counted as Weekend / Weekly Off

      // Check if this date has a declared holiday
      const matchedHoliday = holidays.find(h => {
        const hd = new Date(h.date);
        const hdIst = new Date(hd.getTime() + (5.5 * 60 * 60 * 1000));
        return hdIst.getUTCFullYear() === currentDate.getFullYear() &&
               hdIst.getUTCMonth() === currentDate.getMonth() &&
               hdIst.getUTCDate() === currentDate.getDate();
      });

      // Check if this date falls within any approved leave
      const matchedLeave = approvedLeaves.find(l => {
        const s = new Date(l.startDate);
        const sIst = new Date(s.getTime() + (5.5 * 60 * 60 * 1000));
        sIst.setUTCHours(0, 0, 0, 0);
        
        const e = new Date(l.endDate);
        const eIst = new Date(e.getTime() + (5.5 * 60 * 60 * 1000));
        eIst.setUTCHours(23, 59, 59, 999);
        
        const currentIst = new Date(Date.UTC(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), 12, 0, 0, 0));
        return currentIst >= sIst && currentIst <= eIst;
      });

      let status = '-';
      let remarks = '-';

      if (matchedHoliday) {
        status = 'Holiday';
        remarks = matchedHoliday.reason || 'Official Holiday';
      } else if (matchedLeave) {
        status = 'Paid Leave';
        remarks = `${matchedLeave.leaveType} Leave (${matchedLeave.reason || 'Approved'})`;
      } else if (record) {
        status = record.status;
        remarks = record.remarks || '-';
      } else {
        const isFuture = currentDate > today;
        const isBeforeJoining = currentDate < joiningDayStart;

        if (isFuture || isBeforeJoining) {
          status = '-';
        } else {
          status = isWeekend ? 'Weekend' : 'Absent';
        }
      }

      if (status === 'Present' || status === 'Work from Home') presentCount++;
      else if (status === 'Half Day') halfDayCount++;
      else if (status === 'Late') lateCount++;
      else if (status === 'Paid Leave' || status === 'Leave') paidLeaveCount++;
      else if (status === 'Unpaid Leave') unpaidLeaveCount++;
      else if (status === 'Holiday') holidayCount++;
      else if (status === 'Absent') absentCount++;
      else if (status === 'Weekend') weekendCount++;

      // Check for missing punch out (checked in, but never checked out)
      const hasCheckIn = Boolean(record && record.checkIn && record.checkIn !== '-' && String(record.checkIn).trim() !== '');
      const hasNoCheckOut = !record || !record.checkOut || record.checkOut === '-' || String(record.checkOut).trim() === '';
      let isMissingPunchOut = false;

      if (hasCheckIn && hasNoCheckOut && status !== 'Weekend' && status !== 'Holiday') {
        const isCurrentDay = currentDate.getFullYear() === today.getFullYear() &&
                             currentDate.getMonth() === today.getMonth() &&
                             currentDate.getDate() === today.getDate();
        const now = new Date();
        if (!isCurrentDay || now.getHours() >= 19) {
          missingPunchOutCount++;
          isMissingPunchOut = true;
        }
      }

      report.push({
        date: currentDate.toISOString(),
        dayOfWeek: currentDate.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }),
        status: status,
        checkIn: record ? record.checkIn || '-' : '-',
        checkOut: record ? record.checkOut || '-' : '-',
        workingHours: record ? (record.workingHours || 0) : 0,
        remarks: remarks,
        isMissingPunchOut: isMissingPunchOut
      });
    }

    return res.status(200).json({
      success: true,
      employee: {
        id: employee._id,
        name: employee.name,
        lastName: employee.lastName,
        department: employee.department || 'Unassigned',
        designation: employee.designation || 'Staff',
        profilePicture: employee.profilePicture,
        dateOfJoining: employee.dateOfJoining || employee.createdAt
      },
      summaryStats: {
        totalDays: daysInMonth,
        presentDays: presentCount,
        halfDays: halfDayCount,
        lateDays: lateCount,
        paidLeavesCount: paidLeaveCount,
        unpaidLeavesCount: unpaidLeaveCount,
        missingPunchOutCount: missingPunchOutCount,
        holidaysCount: holidayCount,
        absentDays: absentCount,
        weekendDays: weekendCount,
        monthlyPaidLeavesQuota: attendanceSettings.monthlyPaidLeavesQuota || 2,
        halfDayThresholdHours: attendanceSettings.halfDayThresholdHours || 4.0
      },
      report
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Mark a date as a Holiday and auto-create attendance records for all active employees
// @desc    Mark a single or multi-day range holiday
// @route   POST /api/admin/attendance/holiday
// @access  Private (Admin only)
exports.markHoliday = async (req, res, next) => {
  try {
    const { date, startDate, endDate, reason } = req.body;
    
    const rawStart = startDate || date;
    const rawEnd = endDate || startDate || date;

    if (!rawStart) {
      return res.status(400).json({ success: false, message: 'Please specify the holiday date or start date.' });
    }

    let start = new Date(rawStart);
    let end = new Date(rawEnd);

    if (isNaN(start.getTime())) {
      return res.status(400).json({ success: false, message: 'Please provide a valid start date.' });
    }
    if (isNaN(end.getTime())) {
      end = new Date(start);
    }

    // Auto-swap if start is after end
    if (start > end) {
      const temp = start;
      start = end;
      end = temp;
    }

    // Calculate all dates in the range
    const daysList = [];
    const cur = new Date(start);
    cur.setHours(0, 0, 0, 0);
    const normalizedEnd = new Date(end);
    normalizedEnd.setHours(0, 0, 0, 0);

    while (cur <= normalizedEnd) {
      daysList.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }

    if (daysList.length > 60) {
      return res.status(400).json({ success: false, message: 'Holiday range cannot exceed 60 days at once.' });
    }

    // Fetch all active/approved employees
    const employees = await Employee.find({ status: { $in: ['active', 'approved'] } });

    const createdHolidays = [];
    const updatedHolidays = [];

    for (const day of daysList) {
      const { start: startOfDay, end: endOfDay } = getIstTodayBoundaries(day);

      // Check if holiday already exists
      let holiday = await Holiday.findOne({
        date: { $gte: startOfDay, $lte: endOfDay }
      });

      if (holiday) {
        if (reason && holiday.reason !== reason) {
          holiday.reason = reason;
          await holiday.save();
        }
        updatedHolidays.push(holiday);
      } else {
        holiday = await Holiday.create({
          date: startOfDay,
          reason: reason || 'System Holiday'
        });
        createdHolidays.push(holiday);
      }

      // For each employee, create or update attendance for that date to status 'Holiday'
      for (const emp of employees) {
        let attendance = await Attendance.findOne({
          employee: emp._id,
          date: { $gte: startOfDay, $lte: endOfDay }
        });

        if (attendance) {
          attendance.status = 'Holiday';
          attendance.remarks = reason || 'System Holiday';
          attendance.checkIn = '';
          attendance.checkOut = '';
          await attendance.save();
        } else {
          await Attendance.create({
            employee: emp._id,
            date: startOfDay,
            status: 'Holiday',
            checkIn: '',
            checkOut: '',
            remarks: reason || 'System Holiday'
          });
        }
      }
    }

    // Broadcast holiday notification to all active employees
    try {
      const formattedStartDate = new Date(start).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
      });
      const formattedEndDate = new Date(end).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
      });

      const dateLabel = daysList.length > 1 
        ? `${formattedStartDate} to ${formattedEndDate} (${daysList.length} days)` 
        : formattedStartDate;

      const notificationsToInsert = employees.map((emp) => ({
        recipient: emp._id,
        targetUser: emp._id,
        senderName: 'Admin',
        title: 'Holiday Announcement',
        message: `New holiday announced: ${reason || 'System Holiday'} on ${dateLabel}.`,
        type: 'HOLIDAY_ANNOUNCEMENT',
        module: 'Attendance',
        priority: 'MEDIUM'
      }));

      if (notificationsToInsert.length > 0) {
        await Notification.insertMany(notificationsToInsert);
      }
    } catch (notifErr) {
      console.warn('Failed to broadcast holiday notifications:', notifErr.message);
    }

    const totalDays = daysList.length;
    const msg = totalDays > 1 
      ? `Successfully declared ${totalDays} holidays for ${reason || 'System Holiday'}.` 
      : `Holiday successfully marked.`;

    return res.status(200).json({
      success: true,
      message: msg,
      count: totalDays,
      createdCount: createdHolidays.length,
      holiday: createdHolidays[0] || updatedHolidays[0]
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all holidays
// @route   GET /api/admin/holidays
// @access  Private (Admin only)
exports.getHolidays = async (req, res, next) => {
  try {
    const holidays = await Holiday.find().sort({ date: -1 });
    return res.status(200).json({ success: true, holidays });
  } catch (err) {
    next(err);
  }
};

// @desc    Update holiday details
// @route   PUT /api/admin/attendance/holiday/:id
// @access  Private (Admin only)
exports.updateHoliday = async (req, res, next) => {
  try {
    const { date, reason } = req.body;
    const holiday = await Holiday.findById(req.params.id);
    if (!holiday) {
      return res.status(404).json({ success: false, message: 'Holiday record not found.' });
    }

    // Keep old date parameters for cleaning attendance logs if date changes
    const { start: oldStartOfDay, end: oldEndOfDay } = getIstTodayBoundaries(holiday.date);

    if (date) {
      const { start: newStart, end: newEnd } = getIstTodayBoundaries(date);

      // Check if another holiday is declared on this new date
      const duplicate = await Holiday.findOne({
        _id: { $ne: holiday._id },
        date: { $gte: newStart, $lte: newEnd }
      });
      if (duplicate) {
        return res.status(400).json({ success: false, message: 'A holiday is already declared on this new date.' });
      }

      holiday.date = newStart;
    }

    if (reason) {
      holiday.reason = reason;
    }

    await holiday.save();

    // Sync corresponding Attendance records
    // 1. Delete attendance logs of old date
    await Attendance.deleteMany({
      status: 'Holiday',
      date: { $gte: oldStartOfDay, $lte: oldEndOfDay }
    });

    // 2. Create attendance logs for new date
    const { start: finalStart, end: finalEnd } = getIstTodayBoundaries(holiday.date);

    const employees = await Employee.find({ status: { $in: ['active', 'approved'] } });
    for (const emp of employees) {
      let attendance = await Attendance.findOne({
        employee: emp._id,
        date: { $gte: finalStart, $lte: finalEnd }
      });

      if (attendance) {
        attendance.status = 'Holiday';
        attendance.remarks = holiday.reason;
        attendance.checkIn = '';
        attendance.checkOut = '';
        await attendance.save();
      } else {
        await Attendance.create({
          employee: emp._id,
          date: finalStart,
          status: 'Holiday',
          checkIn: '',
          checkOut: '',
          remarks: holiday.reason
        });
      }
    }

    // Broadcast updated holiday notification to active employees
    try {
      const holidayDateFormatted = new Date(holiday.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
      });
      const notificationsToInsert = employees.map((emp) => ({
        recipient: emp._id,
        targetUser: emp._id,
        senderName: 'Admin',
        title: 'Holiday Updated',
        message: `Holiday updated: ${holiday.reason || 'Holiday'} on ${holidayDateFormatted}.`,
        type: 'HOLIDAY_UPDATED',
        module: 'Attendance',
        priority: 'MEDIUM'
      }));

      if (notificationsToInsert.length > 0) {
        await Notification.insertMany(notificationsToInsert);
      }
    } catch (notifErr) {
      console.warn('Failed to broadcast holiday update notifications:', notifErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Holiday details successfully updated and synchronized.',
      holiday
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete/Cancel a declared holiday
// @route   DELETE /api/admin/attendance/holiday/:id
// @access  Private (Admin only)
exports.deleteHoliday = async (req, res, next) => {
  try {
    const holiday = await Holiday.findById(req.params.id);
    if (!holiday) {
      return res.status(404).json({ success: false, message: 'Holiday record not found.' });
    }

    const { start: startOfDay, end: endOfDay } = getIstTodayBoundaries(holiday.date);

    // Delete holiday definition
    await Holiday.findByIdAndDelete(req.params.id);

    // Delete matching 'Holiday' status attendance logs so employees' records revert
    await Attendance.deleteMany({
      status: 'Holiday',
      date: { $gte: startOfDay, $lte: endOfDay }
    });

    // Broadcast holiday cancellation notification to active employees
    try {
      const holidayDateFormatted = new Date(holiday.date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
      });
      const employees = await Employee.find({ status: { $in: ['active', 'approved'] } });
      const notificationsToInsert = employees.map((emp) => ({
        recipient: emp._id,
        targetUser: emp._id,
        senderName: 'Admin',
        title: 'Holiday Cancelled',
        message: `Holiday for ${holidayDateFormatted} (${holiday.reason || 'Office Closure'}) has been cancelled by Admin.`,
        type: 'HOLIDAY_CANCELLED',
        module: 'Attendance',
        priority: 'MEDIUM'
      }));

      if (notificationsToInsert.length > 0) {
        await Notification.insertMany(notificationsToInsert);
      }
    } catch (notifErr) {
      console.warn('Failed to broadcast holiday cancellation notifications:', notifErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Holiday successfully canceled and attendance logs reverted.'
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get attendance & shift settings
// @route   GET /api/admin/attendance/settings
// @access  Private (Admin only)
exports.getAttendanceSettings = async (req, res, next) => {
  try {
    const Settings = require('../../models/Settings');
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    const attendanceSettings = settings.attendance || {
      officeStartTime: '10:00',
      officeEndTime: '18:00',
      lateThresholdTime: '10:15',
      halfDayThresholdHours: 4.0,
      fullDayThresholdHours: 8.0,
      monthlyPaidLeavesQuota: 2,
      geofencingEnabled: false,
      officeLatitude: 26.9405,
      officeLongitude: 75.7145,
      allowedRadius: 100
    };

    return res.status(200).json({
      success: true,
      settings: attendanceSettings
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update attendance & shift settings
// @route   PUT /api/admin/attendance/settings
// @access  Private (Admin only)
exports.updateAttendanceSettings = async (req, res, next) => {
  try {
    const {
      officeStartTime,
      officeEndTime,
      lateThresholdTime,
      halfDayThresholdHours,
      fullDayThresholdHours,
      monthlyPaidLeavesQuota,
      geofencingEnabled,
      officeLatitude,
      officeLongitude,
      allowedRadius
    } = req.body;

    const Settings = require('../../models/Settings');
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    if (!settings.attendance) {
      settings.attendance = {};
    }

    if (officeStartTime !== undefined) settings.attendance.officeStartTime = officeStartTime;
    if (officeEndTime !== undefined) settings.attendance.officeEndTime = officeEndTime;
    if (lateThresholdTime !== undefined) settings.attendance.lateThresholdTime = lateThresholdTime;
    if (halfDayThresholdHours !== undefined) settings.attendance.halfDayThresholdHours = Number(halfDayThresholdHours);
    if (fullDayThresholdHours !== undefined) settings.attendance.fullDayThresholdHours = Number(fullDayThresholdHours);
    if (monthlyPaidLeavesQuota !== undefined) settings.attendance.monthlyPaidLeavesQuota = Number(monthlyPaidLeavesQuota);
    if (geofencingEnabled !== undefined) settings.attendance.geofencingEnabled = geofencingEnabled === true || geofencingEnabled === 'true';
    if (officeLatitude !== undefined) settings.attendance.officeLatitude = Number(officeLatitude);
    if (officeLongitude !== undefined) settings.attendance.officeLongitude = Number(officeLongitude);
    if (allowedRadius !== undefined) settings.attendance.allowedRadius = Number(allowedRadius);

    await settings.save();

    return res.status(200).json({
      success: true,
      message: 'Attendance and shift timings updated successfully.',
      settings: settings.attendance
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update employee attendance timing (Per-employee Shift Control)
// @route   PUT /api/admin/employees/:id/attendance-timing
// @access  Private (Admin only)
exports.updateEmployeeTiming = async (req, res, next) => {
  try {
    const { enabled, startTime, endTime, lateAfter, halfDayHours } = req.body;
    
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    if (!employee.attendanceSchedule) {
      employee.attendanceSchedule = {};
    }

    if (enabled !== undefined) employee.attendanceSchedule.enabled = enabled;
    if (startTime !== undefined) employee.attendanceSchedule.startTime = startTime;
    if (endTime !== undefined) employee.attendanceSchedule.endTime = endTime;
    if (lateAfter !== undefined) employee.attendanceSchedule.lateAfter = lateAfter;
    if (halfDayHours !== undefined) employee.attendanceSchedule.halfDayHours = Number(halfDayHours);

    await employee.save();

    return res.status(200).json({
      success: true,
      message: 'Employee attendance timing updated successfully.',
      schedule: employee.attendanceSchedule
    });
  } catch (err) {
    next(err);
  }
};
// @desc    Update employee attendance manually (Admin only)
// @route   PUT /api/admin/attendance/record
// @access  Private (Admin only)
exports.updateEmployeeAttendanceRecord = async (req, res, next) => {
  try {
    const { employeeId, date, status, checkIn, checkOut, remarks } = req.body;

    if (!employeeId || !date || !status) {
      return res.status(400).json({ success: false, message: 'Please provide employeeId, date, and status' });
    }

    // Role check for admin (if protect doesn't strictly verify admin-only)
    // Though usually protected by router admin middleware, we'll double check.

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    // Logic validation for times
    if (checkIn && checkOut && checkIn !== '-' && checkOut !== '-') {
      // Basic string compare since format is usually HH:MM AM/PM or HH:MM
      const toMinutes = (timeStr) => {
        let [time, modifier] = timeStr.split(' ');
        let [hours, minutes] = time.split(':');
        hours = parseInt(hours, 10);
        minutes = parseInt(minutes, 10);
        if (hours === 12) {
          hours = 0;
        }
        if (modifier === 'PM') {
          hours += 12;
        }
        return hours * 60 + minutes;
      };
      
      const inMins = toMinutes(checkIn);
      const outMins = toMinutes(checkOut);
      if (outMins <= inMins) {
        return res.status(400).json({ success: false, message: 'Check-out time must be logically after check-in time' });
      }
    }

    const { start, end } = getIstTodayBoundaries(date);

    let attendance = await Attendance.findOne({
      employee: employeeId,
      date: { $gte: start, $lte: end }
    });

    if (attendance) {
      attendance.status = status;
      attendance.checkIn = checkIn || attendance.checkIn;
      attendance.checkOut = checkOut || attendance.checkOut;
      if (remarks) attendance.remarks = remarks;
      await attendance.save();
    } else {
      // Create new record
      const attendanceDate = new Date(date);
      // Ensure date is set properly to the specified day (noon UTC to avoid TZ issues if needed, or just start of day)
      // We will use the 'start' calculated above
      attendance = await Attendance.create({
        employee: employeeId,
        date: start,
        status,
        checkIn: checkIn || '-',
        checkOut: checkOut || '-',
        remarks: remarks || 'Created manually by Admin'
      });
    }

    // Create Notification
    try {
      const formattedDate = new Date(date).toLocaleDateString('en-GB');
      await Notification.create({
        recipient: employeeId,
        targetUser: employeeId,
        senderName: 'System Admin',
        title: 'Attendance Corrected',
        message: `Your attendance for ${formattedDate} has been manually corrected to ${status}.`,
        type: 'ATTENDANCE_CORRECTION',
        module: 'Attendance',
        priority: 'NORMAL'
      });
    } catch (notifErr) {
      console.error('Error creating attendance correction notification:', notifErr);
    }

    return res.status(200).json({
      success: true,
      message: 'Attendance record updated successfully.',
      attendance
    });

  } catch (err) {
    next(err);
  }
};
