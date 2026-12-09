import React from 'react';
import './reservation-view.css';
import { VehicleReservationFlow } from './VehicleReservationFlow';
import { PersonalParkingFlow } from './PersonalParkingFlow';

export interface ReservationViewProps {
  mode?: 'vehicle' | 'parking';
  preselectedHubId?: string;
  preselectedVehicleId?: string;
  preselectedSlotId?: string;
  onGoHome?: () => void;
}

export const ReservationView: React.FC<ReservationViewProps> = ({
  mode = 'vehicle',
  preselectedHubId,
  preselectedVehicleId,
  preselectedSlotId,
  onGoHome,
}) => {
  if (mode === 'parking') {
    return (
      <PersonalParkingFlow
        preselectedHubId={preselectedHubId}
        preselectedSlotId={preselectedSlotId}
        onGoHome={onGoHome}
      />
    );
  }

  return (
    <VehicleReservationFlow
      preselectedHubId={preselectedHubId}
      preselectedVehicleId={preselectedVehicleId}
      onGoHome={onGoHome}
    />
  );
};
