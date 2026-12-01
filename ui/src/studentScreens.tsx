import type { ScreenDefinition } from './screenCatalog';
import { HubSearch as UC04HubSearch } from './modules/student/UC04HubSearch';
import { UC05HubStatus } from './modules/student/UC05HubStatus';
import { VehicleBooking } from './modules/student/UC06VehicleBooking';
import { VehicleQr } from './modules/student/UC07VehiclePickup';
import { TripTracking, ReturnSuccess } from './modules/student/UC08VehicleReturn';
import { ParkingBooking, ParkingQr, ParkingTicket } from './modules/student/UC09Parking';
import { ChargingBooking, ChargingQr, ChargingMonitor } from './modules/student/UC10Charging';
import { SuccessCard } from './modules/shared/SuccessCard';

type Props = { screen: ScreenDefinition; onNavigate: (id: string) => void };

export function StudentScreens({ screen, onNavigate }: Props) {
  switch (screen.id) {
    case 'STU_UC04_HubSearch': return <UC04HubSearch screen={screen} onNavigate={onNavigate} />;
    case 'STU_UC05_VehicleStatus':
    case 'STU_UC05_ParkingStatus':
    case 'STU_UC05_ChargingStatus': return <UC05HubStatus screen={screen} onNavigate={onNavigate} />;
    case 'STU_UC06_VehicleBooking': return <VehicleBooking screen={screen} onNavigate={onNavigate} />;
    case 'STU_UC06_VehicleSuccess': return <SuccessCard kind="vehicle" onNavigate={onNavigate} />;
    case 'STU_UC07_VehicleQR': return <VehicleQr screen={screen} onNavigate={onNavigate} />;
    case 'STU_UC08_TripTracking': return <TripTracking screen={screen} onNavigate={onNavigate} />;
    case 'STU_UC08_ReturnSuccess': return <ReturnSuccess onNavigate={onNavigate} />;
    case 'STU_UC09_ParkingBooking': return <ParkingBooking onNavigate={onNavigate} />;
    case 'STU_UC09_ParkingSuccess': return <SuccessCard kind="parking" onNavigate={onNavigate} />;
    case 'STU_UC09_ParkingQR': return <ParkingQr onNavigate={onNavigate} />;
    case 'STU_UC09_ParkingTicket': return <ParkingTicket />;
    case 'STU_UC10_ChargingBooking': return <ChargingBooking onNavigate={onNavigate} />;
    case 'STU_UC10_ChargingSuccess': return <SuccessCard kind="charging" onNavigate={onNavigate} />;
    case 'STU_UC10_ChargingQR': return <ChargingQr onNavigate={onNavigate} />;
    case 'STU_UC10_ChargingMonitor': return <ChargingMonitor />;
    default: return null;
  }
}
