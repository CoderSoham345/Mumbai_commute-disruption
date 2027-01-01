export interface EmptyAdvisorySample {
  id: string;
  label: string;
  text: string;
}

export const EMPTY_ADVISORY_SAMPLES: readonly EmptyAdvisorySample[] = [
  {
    id: 'central-mega-block',
    label: 'Sample: Central Mega-Block',
    text: '[Central Line] Mega-block on Up Fast line between Matunga and Mulund (10:30 AM - 03:30 PM). Trains diverted to Up Slow line.',
  },
  {
    id: 'heavy-rain-delay',
    label: 'Sample: Heavy Rain Delay',
    text: '[Western Line] Heavy rain and waterlogging near Andheri and Bandra. Slow and Fast locals running 20 mins late.',
  },
  {
    id: 'harbour-signal-failure',
    label: 'Sample: Harbour Signal Failure',
    text: '[Harbour Line] Signal failure reported at Wadala Road. Services toward Panvel delayed by 15 mins.',
  },
];
