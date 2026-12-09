// ไฟล์: config.js
export const firebaseConfig = {
  apiKey: "AIzaSyC9ZztERHOB5jnlPKLCuvnLZ_6PJP1EcDs",
  authDomain: "air-con-e429c.firebaseapp.com",
  projectId: "air-con-e429c",
  storageBucket: "air-con-e429c.firebasestorage.app",
  messagingSenderId: "155550058451",
  appId: "1:155550058451:web:6563841bc98445203b5126",
  measurementId: "G-4PDV47VEEG"
};

// URL ที่ได้จากการ Deploy Google Apps Script
export const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyYSXzvPg8g6G48P48MzlB7PWhmtXbPuflRBr4sI1mvOeHM69myTPpkO9pySglWY_3uNQ/exec";

// รหัสลับสำหรับสมัครบัญชี "ครูผู้สอน (Admin)" (ตั้งเปลี่ยนเองได้)
export const TEACHER_REGISTER_CODE = "TEACHER2026";

// ตั้งค่าแบบทดสอบ
export const QUIZ_SETTINGS = {
  questionsPerAttempt: 20, // จำนวนข้อต่อรอบ
  maxAttempts: 3           // ทำซ้ำได้สูงสุด 3 ครั้ง
};

// รายชื่อ 8 บทเรียน วิชาเครื่องปรับอากาศ ระดับ ปวช.ไฟฟ้า
export const UNITS = [
  { id: 'Unit1', code: 'บทที่ 1', title: 'ความรู้เบื้องต้นและหลักการทำความเย็น', desc: 'วัฏจักรการทำความเย็น อุณหภูมิ ความดัน และการถ่ายเทความร้อน' },
  { id: 'Unit2', code: 'บทที่ 2', title: 'สารทำความเย็นและน้ำมันหล่อลื่น', desc: 'ชนิด คุณสมบัติ มาตรฐานความปลอดภัย และการเลือกใช้งาน' },
  { id: 'Unit3', code: 'บทที่ 3', title: 'ส่วนประกอบหลักของระบบปรับอากาศ', desc: 'คอมเพรสเซอร์ คอนเดนเซอร์ เอวาพอเรเตอร์ และอุปกรณ์ลดความดัน' },
  { id: 'Unit4', code: 'บทที่ 4', title: 'ระบบไฟฟ้าและอุปกรณ์ควบคุม', desc: 'วงจรไฟฟ้า รีเลย์ คาปาซิเตอร์ เทอร์โมสตัท และระบบอินเวอร์เตอร์' },
  { id: 'Unit5', code: 'บทที่ 5', title: 'เครื่องมือและอุปกรณ์งานบริการ', desc: 'เกจวัดแรงดัน แวคคั่มปั๊ม เครื่องบานแฟร์ และเครื่องมือวัดไฟฟ้า' },
  { id: 'Unit6', code: 'บทที่ 6', title: 'การติดตั้งเครื่องปรับอากาศแบบแยกส่วน', desc: 'การเลือกตำแหน่ง การเดินท่อสารทำความเย็น และการเดินสายไฟ' },
  { id: 'Unit7', code: 'บทที่ 7', title: 'การทำสุญญากาศและเติมสารทำความเย็น', desc: 'การตรวจเช็กรอยรั่ว การทำสุญญากาศ และการชั่งน้ำหนักเติมสาร' },
  { id: 'Unit8', code: 'บทที่ 8', title: 'การบำรุงรักษาและตรวจซ่อมข้อขัดข้อง', desc: 'การล้างทำความสะอาด การวิเคราะห์อาการเสีย และการแก้ไขปัญหา' }
];
