export class Trip {
  constructor(
    public readonly tripId: string,
    public readonly studentId: string,
    public readonly vehicleId: string,
    public readonly startHubId: string,
    public endHubId: string | null = null,
    public startTime: Date = new Date(),
    public endTime: Date | null = null,
  ) {}
}
