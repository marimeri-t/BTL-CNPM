export class ParkingTicket {
  constructor(
    public readonly ticketId: string,
    public readonly studentId: string,
    public readonly slotId: string,
    public startTime: Date,
    public endTime: Date,
    public qrCode: string,
    public licensePlate: string,
  ) {}
}
