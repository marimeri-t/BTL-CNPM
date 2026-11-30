import { Router, Request, Response } from 'express';
import { Location } from '../shared_core/entities';
import { SearchService } from '../modules/m2_search/SearchService';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { SortCriteria } from '../modules/m2_search/SearchModels';

export class SearchController {
  public readonly router = Router();

  constructor(
    private readonly searchService: SearchService = new SearchService(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
  ) {
    this.router.post('/hubs', this.searchHubs.bind(this));
    this.router.get('/hubs/:hubId', this.getHubDetail.bind(this));
  }

  searchHubs(req: Request, res: Response): void {
    try {
      const { origin, destination, filters, sortBy } = req.body;
      const results = this.searchService.searchHubs(
        new Location(origin?.latitude ?? 10.8785, origin?.longitude ?? 106.8062),
        new Location(destination?.latitude ?? 10.8669, destination?.longitude ?? 106.8016),
        filters ?? {},
        (sortBy as SortCriteria) ?? SortCriteria.DISTANCE,
      );
      res.json({ success: true, data: results });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  getHubDetail(req: Request, res: Response): void {
    const hubId = String(req.params.hubId);
    const hub = this.hubMonitor.getHubDetail(hubId);
    if (!hub) {
      res.status(404).json({ success: false, message: 'Hub not found' });
      return;
    }
    res.json({
      success: true,
      data: {
        hub,
        vehicles: this.hubMonitor.listVehicles(hubId),
        slots: this.hubMonitor.listSlots(hubId),
        ports: this.hubMonitor.listPorts(hubId),
      },
    });
  }
}
