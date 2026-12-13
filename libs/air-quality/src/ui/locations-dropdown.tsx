import { LocationDTO } from '@frontend/open-api';
import { Dropdown, Input } from '@frontend/shared';
import { createMemo } from 'solid-js';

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
  const items = createMemo<Item[]>(() =>
    props.locations
      .filter(loc => loc.id)
      .map(loc => {
        const parts = [loc.name, loc.locality, loc.country?.name].filter(Boolean);
        return { label: `${parts.join(', ')} [${loc.sensors?.length ?? 0}]`, id: loc.id as number };
      })
  );

  const isDisabled = () =>
    props.disabled || !props.city.trim() || !props.country.trim() || props.locations.length === 0;
  const label = () =>
    (props.selectedLocationId && items().find(i => i.id === props.selectedLocationId)?.label) || 'Select location';

  return (
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          value={props.country}
          onChange={props.onCountryChange}
          placeholder="Country"
          pattern={LOCATION_PATTERN}
        />
        <Input
          value={props.city}
          onChange={props.onCityChange}
          placeholder="City"
          onBlur={props.onReload}
          onEnter={props.onReload}
          pattern={LOCATION_PATTERN}
        />
      </div>
      <div>
        <Dropdown
          label={label()}
          disabled={isDisabled()}
          payload={items()}
          labelFn={(i: Item) => i.label}
          onSelect={(i: Item) => props.onLocationChange(i.id)}
        />
      </div>
    </div>
  );
}
