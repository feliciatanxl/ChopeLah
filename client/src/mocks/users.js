/**
 * Fictional demonstration people. No real names, emails or credentials.
 * Passwords are intentionally absent: demo sign-in is role-based and the
 * production build will use Amazon Cognito.
 */
export const USERS = [
  { id: 'stu-felicia', role: 'student', name: 'Felicia Tan', firstName: 'Felicia', email: 'felicia.tan@student.demo.edu.sg', studentId: '2401234F', course: 'Diploma in Information Technology', year: 2, campusId: 'north', avatarHue: 228 },
  { id: 'stu-marcus', role: 'student', name: 'Marcus Lim', firstName: 'Marcus', email: 'marcus.lim@student.demo.edu.sg', studentId: '2305678K', course: 'Diploma in Digital & Visual Effects', year: 3, campusId: 'north', avatarHue: 20 },
  { id: 'stu-aisyah', role: 'student', name: 'Nur Aisyah Binte Rahman', firstName: 'Aisyah', email: 'nur.aisyah@student.demo.edu.sg', studentId: '2402345B', course: 'Diploma in Media & Communication', year: 2, campusId: 'north', avatarHue: 330 },
  { id: 'stu-arjun', role: 'student', name: 'Arjun Raj', firstName: 'Arjun', email: 'arjun.raj@student.demo.edu.sg', studentId: '2501122C', course: 'Diploma in Cybersecurity & Networking', year: 1, campusId: 'north', avatarHue: 160 },
  { id: 'stu-chloe', role: 'student', name: 'Chloe Wong', firstName: 'Chloe', email: 'chloe.wong@student.demo.edu.sg', studentId: '2306789D', course: 'Diploma in Game Development', year: 3, campusId: 'north', avatarHue: 280 },
  { id: 'stu-daniel', role: 'student', name: 'Daniel Koh', firstName: 'Daniel', email: 'daniel.koh@student.demo.edu.sg', studentId: '2403456E', course: 'Diploma in Engineering (IoT)', year: 2, campusId: 'north', avatarHue: 200 },
  { id: 'stu-priya', role: 'student', name: 'Priya Nair', firstName: 'Priya', email: 'priya.nair@student.demo.edu.sg', studentId: '2504567G', course: 'Diploma in Event Management', year: 1, campusId: 'north', avatarHue: 45 },
  { id: 'stu-ethan', role: 'student', name: 'Ethan Ng', firstName: 'Ethan', email: 'ethan.ng@student.demo.edu.sg', studentId: '2307890H', course: 'Diploma in Information Technology', year: 3, campusId: 'north', avatarHue: 120 },
  { id: 'staff-ravi', role: 'staff', name: 'Ravi Kumar', firstName: 'Ravi', email: 'ravi.kumar@staff.demo.edu.sg', title: 'Equipment Officer', department: 'School of IT', campusId: 'north', avatarHue: 210 },
  { id: 'staff-huimin', role: 'staff', name: 'Lee Hui Min', firstName: 'Hui Min', email: 'lee.huimin@staff.demo.edu.sg', title: 'Lecturer, Media Production', department: 'School of Design & Media', campusId: 'north', avatarHue: 300 },
];

/** Shown on the demo sign-in panel. */
export const DEMO_ACCOUNTS = [
  { userId: 'stu-felicia', label: 'Student', hint: 'Felicia · active loan, collection ready, pending request' },
  { userId: 'stu-marcus', label: 'Student (overdue)', hint: 'Marcus · has an overdue GoPro' },
  { userId: 'staff-ravi', label: 'Staff', hint: 'Ravi · Equipment Officer' },
];
