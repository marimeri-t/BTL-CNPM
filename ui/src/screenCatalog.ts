export type ScreenRole = 'guest' | 'student' | 'operator';

export interface ScreenDefinition {
  id: string;
  title: string;
  role: ScreenRole;
  group: string;
}

export const screens: ScreenDefinition[] = [
  { id: 'AUTH_UC01_Register', title: 'Đăng ký tài khoản', role: 'guest', group: 'Tài khoản' },
  { id: 'AUTH_UC02_Login', title: 'Đăng nhập', role: 'guest', group: 'Tài khoản' },
  { id: 'AUTH_UC03_Logout', title: 'Xác nhận đăng xuất', role: 'student', group: 'Tài khoản' },
  { id: 'STU_UC04_HubSearch', title: 'Tra cứu Hub', role: 'student', group: 'Tra cứu Hub' },
  { id: 'STU_UC05_VehicleStatus', title: 'Chi tiết Hub · Phương tiện', role: 'student', group: 'Chi tiết Hub' },
  { id: 'STU_UC05_ParkingStatus', title: 'Chi tiết Hub · Chỗ đỗ xe', role: 'student', group: 'Chi tiết Hub' },
  { id: 'STU_UC05_ChargingStatus', title: 'Chi tiết Hub · Cổng sạc', role: 'student', group: 'Chi tiết Hub' },
  { id: 'STU_UC06_VehicleBooking', title: 'Đặt xe dùng chung', role: 'student', group: 'Đặt xe' },
  { id: 'STU_UC06_VehicleSuccess', title: 'Đặt xe thành công', role: 'student', group: 'Đặt xe' },
  { id: 'STU_UC07_VehicleQR', title: 'Mã nhận xe tại trụ', role: 'student', group: 'Đặt xe' },
  { id: 'STU_UC08_TripTracking', title: 'Theo dõi hành trình', role: 'student', group: 'Trả xe' },
  { id: 'STU_UC08_ReturnSuccess', title: 'Trả xe thành công', role: 'student', group: 'Trả xe' },
  { id: 'STU_UC09_ParkingBooking', title: 'Đặt chỗ đỗ xe', role: 'student', group: 'Đặt chỗ đỗ' },
  { id: 'STU_UC09_ParkingSuccess', title: 'Đặt chỗ thành công', role: 'student', group: 'Đặt chỗ đỗ' },
  { id: 'STU_UC09_ParkingQR', title: 'Mã check-in chỗ đỗ', role: 'student', group: 'Đặt chỗ đỗ' },
  { id: 'STU_UC09_ParkingTicket', title: 'Vé đặt chỗ & gia hạn', role: 'student', group: 'Đặt chỗ đỗ' },
  { id: 'STU_UC10_ChargingBooking', title: 'Đăng ký lịch sạc', role: 'student', group: 'Lịch sạc' },
  { id: 'STU_UC10_ChargingSuccess', title: 'Đăng ký sạc thành công', role: 'student', group: 'Lịch sạc' },
  { id: 'STU_UC10_ChargingQR', title: 'Mã check-in sạc', role: 'student', group: 'Lịch sạc' },
  { id: 'STU_UC10_ChargingMonitor', title: 'Theo dõi tiến trình sạc', role: 'student', group: 'Lịch sạc' },
  { id: 'OPS_UC12_HubOverview', title: 'Tổng quan mạng lưới', role: 'operator', group: 'Tổng quan' },
  { id: 'OPS_UC13_VehicleStatus', title: 'Chi tiết Hub · Phương tiện', role: 'operator', group: 'Chi tiết Hub' },
  { id: 'OPS_UC13_ParkingStatus', title: 'Chi tiết Hub · Chỗ đỗ xe', role: 'operator', group: 'Chi tiết Hub' },
  { id: 'OPS_UC13_ChargingStatus', title: 'Chi tiết Hub · Cổng sạc', role: 'operator', group: 'Chi tiết Hub' },
  { id: 'OPS_UC14_AlertList', title: 'Danh sách cảnh báo', role: 'operator', group: 'Cảnh báo' },
  { id: 'OPS_UC14_AlertPopup', title: 'Popup cảnh báo quá tải', role: 'operator', group: 'Cảnh báo' },
  { id: 'OPS_UC15_DispatchCreate', title: 'Tạo lệnh điều phối', role: 'operator', group: 'Điều phối' },
  { id: 'OPS_UC15_MinVehicleConfig', title: 'Cấu hình xe tối thiểu', role: 'operator', group: 'Điều phối' },
  { id: 'OPS_UC16_IncidentList', title: 'Danh sách sự cố', role: 'operator', group: 'Quản lý sự cố' },
  { id: 'OPS_UC16_IncidentDetail', title: 'Chi tiết phiếu sự cố', role: 'operator', group: 'Quản lý sự cố' },
  { id: 'OPS_UC16_IncidentCreate', title: 'Tạo báo cáo sự cố', role: 'operator', group: 'Quản lý sự cố' },
  { id: 'OPS_UC17_ChargingSchedule', title: 'Lập lịch sạc thông minh', role: 'operator', group: 'Lịch sạc thông minh' },
  { id: 'OPS_UC17_PriorityWeights', title: 'Tùy chỉnh tiêu chí ưu tiên', role: 'operator', group: 'Lịch sạc thông minh' },
  { id: 'OPS_UC18_SimulationSetup', title: 'Mô phỏng · Cấu hình', role: 'operator', group: 'Mô phỏng' },
  { id: 'OPS_UC18_SimulationRun', title: 'Mô phỏng · Đang chạy', role: 'operator', group: 'Mô phỏng' },
  { id: 'OPS_UC18_SimulationResults', title: 'Mô phỏng · Kết quả', role: 'operator', group: 'Mô phỏng' },
  { id: 'OPS_UC18_DispatchRecommendations', title: 'Mô phỏng · Đề xuất điều phối', role: 'operator', group: 'Mô phỏng' },
  { id: 'OPS_UC18_ScenarioComparison', title: 'So sánh kịch bản', role: 'operator', group: 'Mô phỏng' },
];
