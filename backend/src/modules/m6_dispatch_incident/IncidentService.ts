import { v4 as uuidv4 } from 'uuid';
import {
  DataStore,
  StoredChargingScheduleRecord,
  StoredReservationRecord,
} from '../../infrastructure/persistence/DataStore';
import { ChargingPort, SharedVehicle } from '../../shared_core/entities';
import {
  DeviceType,
  PortStatus,
  ReservationStatus,
  ScheduleStatus,
  VehicleStatus,
} from '../../shared_core/enums';
import { IncidentStatus, IncidentTicket } from './types';

export class IncidentService {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  stopChargingSessionSafely(portId: string): void {
    const port = this.store.findById<ChargingPort>('chargingPorts', portId);
    if (port) {
      port.updateStatus(PortStatus.MAINTENANCE);
      this.store.save('chargingPorts', portId, port);
    }

    for (const rec of this.store.findAll<StoredChargingScheduleRecord>('chargingSchedules')) {
      if (
        rec.schedule.portId === portId &&
        (rec.schedule.status === ScheduleStatus.ACTIVE || rec.schedule.status === ScheduleStatus.CONFIRMED)
      ) {
        rec.schedule.status = ScheduleStatus.CANCELLED;
        this.store.save('chargingSchedules', rec.schedule.scheduleId, rec);
      }
    }
  }

  createIncident(deviceId: string, deviceType: DeviceType, details: string): IncidentTicket {
    return this.store.withTransaction(() => {
      const ticketId = uuidv4();
      const createdAt = new Date().toISOString();

      const ticket: IncidentTicket = {
        ticketId,
        deviceId,
        deviceType,
        details,
        status: IncidentStatus.NEW,
        createdAt,
      };
      this.store.save('incidentTickets', ticketId, ticket);

      if (deviceType === DeviceType.VEHICLE) {
        const vehicle = this.store.findById<SharedVehicle>('vehicles', deviceId);
        if (vehicle) {
          vehicle.updateStatus(VehicleStatus.MAINTENANCE);
          this.store.save('vehicles', deviceId, vehicle);
        }

        for (const rec of this.store.findAll<StoredReservationRecord>('reservations')) {
          if (
            rec.reservation.vehicleId === deviceId &&
            (rec.reservation.status === ReservationStatus.PENDING ||
              rec.reservation.status === ReservationStatus.CONFIRMED)
          ) {
            rec.reservation.cancelAndReassign();
            this.store.save('reservations', rec.reservation.reservationId, rec);
          }
        }
      } else if (deviceType === DeviceType.CHARGING_PORT) {
        this.stopChargingSessionSafely(deviceId);
      }

      return ticket;
    });
  }

  getIncidents(): IncidentTicket[] {
    return this.store
      .findAll<IncidentTicket>('incidentTickets')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  assignIncident(ticketId: string, staffId: string): boolean {
    const ticket = this.store.findById<IncidentTicket>('incidentTickets', ticketId);
    if (!ticket) return false;
    ticket.assignedStaffId = staffId;
    ticket.status = IncidentStatus.IN_PROGRESS;
    this.store.save('incidentTickets', ticketId, ticket);
    return true;
  }
}
