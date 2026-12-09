import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredReservationRecord } from '../../infrastructure/persistence/DataStore';
import { GPSLocationService } from '../../infrastructure/integration/GPSLocationService';
import { IoTIntegrationError, IoTLockService } from '../../infrastructure/integration/IoTLockService';
import { Location, ParkingSlot, SharedVehicle, Trip } from '../../shared_core/entities';
import { ReservationStatus, SlotStatus, VehicleStatus } from '../../shared_core/enums';
import { MIN_RENTAL_BATTERY_LEVEL } from './reservationRules';

export interface PickupVerificationResult {
  valid: boolean;
  reason?: string;
}

export class VehiclePickupService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly gpsService: GPSLocationService = new GPSLocationService(),
    private readonly iotLockService: IoTLockService = new IoTLockService(),
  ) {}

  verifyPickupDetailed(
    reservationId: string,
    code: string,
    userLocation: Location,
    studentId: string,
  ): PickupVerificationResult {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (
      !rec ||
      rec.reservation.studentId !== studentId ||
      rec.reservation.status !== ReservationStatus.CONFIRMED
    ) {
      return { valid: false, reason: 'Mã xác thực không hợp lệ hoặc đơn đặt không ở trạng thái chờ nhận.' };
    }
    if (Date.now() > rec.reservation.expiryTime.getTime()) {
      return { valid: false, reason: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' };
    }
    if (rec.pickupCode !== code) {
      return { valid: false, reason: 'Mã xác thực không hợp lệ hoặc đã hết hạn.' };
    }

    const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
    if (!vehicle?.currentHub) {
      return { valid: false, reason: 'Không thể xác định Hub nhận xe của đơn đặt này.' };
    }
    if (!this.gpsService.verifyProximity(userLocation, vehicle.currentHub.location, 0.5)) {
      return { valid: false, reason: 'Bạn đang ở ngoài phạm vi Hub nhận xe cho phép (bán kính 500m).' };
    }
    return { valid: true };
  }

  verifyPickupCodeAndLocation(
    reservationId: string,
    code: string,
    userLocation: Location,
    studentId: string,
  ): boolean {
    return this.verifyPickupDetailed(reservationId, code, userLocation, studentId).valid;
  }

  async unlockVehicleAndStartTrip(reservationId: string, studentId: string): Promise<Trip> {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (
      !rec ||
      rec.reservation.studentId !== studentId ||
      rec.reservation.status !== ReservationStatus.CONFIRMED
    ) {
      throw new Error('Không tìm thấy đơn đặt xe hợp lệ thuộc tài khoản của bạn.');
    }
    if (Date.now() > rec.reservation.expiryTime.getTime()) {
      throw new Error('Đơn đặt xe đã hết thời hạn nhận xe.');
    }

    let targetVehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
    if (
      !targetVehicle ||
      targetVehicle.status !== VehicleStatus.RESERVED ||
      !targetVehicle.currentHub
    ) {
      throw new Error('Không tìm thấy phương tiện.');
    }
    const startHubId = targetVehicle.currentHub.hubId;
    let failedVehicle: SharedVehicle | undefined;

    let unlocked = await this.iotLockService.unlockVehicle(
      targetVehicle.vehicleId,
      targetVehicle.currentSlot?.slotId,
    );

    // Exception E2: Khóa vật lý bị kẹt -> tự động chuyển sang xe dự phòng cùng Hub
    if (!unlocked) {
      const hubId = targetVehicle.currentHub?.hubId;
      const spareVehicle = hubId
        ? this.store
            .findAll<SharedVehicle>('vehicles')
            .find(
              (v) =>
                v.vehicleId !== targetVehicle!.vehicleId &&
                v.currentHub?.hubId === hubId &&
                v.isRentable(MIN_RENTAL_BATTERY_LEVEL),
            )
        : undefined;

      if (spareVehicle) {
        const spareUnlocked = await this.iotLockService.unlockVehicle(
          spareVehicle.vehicleId,
          spareVehicle.currentSlot?.slotId,
        );
        if (spareUnlocked) {
          failedVehicle = targetVehicle;
          targetVehicle = spareVehicle;
          unlocked = true;
        }
      }

      if (!unlocked) {
        throw new Error('Không thể mở khóa thiết bị và không có xe dự phòng khả dụng cùng Hub.');
      }
    }

    const tripId = uuidv4();
    const startTime = new Date();

    try {
      this.store.withTransaction(() => {
        if (failedVehicle) {
          failedVehicle.updateStatus(VehicleStatus.MAINTENANCE);
          this.store.save('vehicles', failedVehicle.vehicleId, failedVehicle);
        }
        rec.reservation.vehicleId = targetVehicle!.vehicleId;
        rec.reservation.status = ReservationStatus.ACTIVE;
        this.store.save('reservations', reservationId, rec);

        if (targetVehicle!.currentSlot) {
          const slot = this.store.findById<ParkingSlot>('parkingSlots', targetVehicle!.currentSlot.slotId);
          if (slot) {
            slot.updateState(SlotStatus.AVAILABLE, new Date());
            this.store.save('parkingSlots', slot.slotId, slot);
          }
        }

        targetVehicle!.status = VehicleStatus.IN_USE;
        targetVehicle!.currentSlot = null;
        targetVehicle!.lastUpdated = new Date();
        this.store.save('vehicles', targetVehicle!.vehicleId, targetVehicle!);

        const trip = new Trip(
          tripId,
          rec.reservation.studentId,
          targetVehicle!.vehicleId,
          startHubId,
          null,
          startTime,
          null,
        );
        this.store.save('trips', tripId, trip);
      });
    } catch (error) {
      try {
        const relocked = await this.iotLockService.lockVehicle(
          targetVehicle.vehicleId,
          targetVehicle.currentSlot?.slotId,
        );
        if (!relocked) {
          throw new IoTIntegrationError('Không thể khóa lại phương tiện sau lỗi ghi nhận chuyến đi.');
        }
      } catch (compensationError) {
        throw new IoTIntegrationError(
          'Đã mở khóa xe nhưng không thể ghi nhận chuyến đi hoặc khóa lại xe; cần kiểm tra thiết bị.',
          { cause: compensationError },
        );
      }
      throw error;
    }
    return this.store.findById<Trip>('trips', tripId)!;
  }
}
