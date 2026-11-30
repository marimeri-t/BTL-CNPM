import { SensorSimulator } from './SensorSimulator';
import { createIotLockServer } from './iotLockServer';

const PORT = Number(process.env.PORT ?? 4100);
const simulator = new SensorSimulator();
const app = createIotLockServer(simulator);

app.listen(PORT, () => {
  console.log(`[HubSimulator] IoT Lock Server listening on http://localhost:${PORT}`);
  simulator.start();
});
