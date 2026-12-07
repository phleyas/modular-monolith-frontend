import { LocationDTO } from '@frontend/open-api';
import { Dropdown, Input } from '@frontend/shared';
import { useMemo } from 'react';

interface Props {
  country: string;
  city: string;
  locations: LocationDTO[];
  disabled: boolean;
  selectedLocationId: number | undefined;
  onCityChange: (city: string) => void;
  onCountryChange: (country: string) => void;
  onLocationChange: (id: number) => void;
  onReload: () => void;
}

export const LOCATION_PATTERN = '^[A-Za-zÄÖÜäöüß ]+$';

interface Item {
  label: string;
  id: number;
}

export function LocationsDropdown(props: Readonly<Props>) {
  const { country, city, locations, disabled, selectedLocationId } = props;

  const items = useMemo<Item[]>(
    () =>
      locations
        .filter(loc => loc.id)
        .map(loc => {
          const parts = [loc.name, loc.locality, loc.country?.name].filter(Boolean);
          return { label: `${parts.join(', ')} [${loc.sensors?.length ?? 0}]`, id: loc.id as number };
        }),
    [locations]
  );

  const isDisabled = disabled || !city.trim() || !country.trim() || locations.length === 0;
  const label = (selectedLocationId && items.find(i => i.id === selectedLocationId)?.label) || 'Select location';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input value={country} onChange={props.onCountryChange} placeholder="Country" pattern={LOCATION_PATTERN} />
        <Input
          value={city}
          onChange={props.onCityChange}
          placeholder="City"
          onBlur={props.onReload}
          onEnter={props.onReload}
          pattern={LOCATION_PATTERN}
        />
      </div>
      <div>
        <Dropdown
          label={label}
          disabled={isDisabled}
          payload={items}
          labelFn={(i: Item) => i.label}
          keyFn={(i: Item) => i.id}
          onSelect={(i: Item) => props.onLocationChange(i.id)}
        />
      </div>
    </div>
  );
}
