import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'

export interface CatalogOption {
  value: string
  label: string
  status?: 'Stable' | 'Unreleased' | 'Archived'
}

export function CatalogSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: CatalogOption[]
  onChange: (value: string) => void
}) {
  const selected = options.find((option) => option.value === value)

  return (
    <Select.Root
      items={options}
      modal={false}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next)
      }}
    >
      <div className="catalog-select">
        <Select.Label className="catalog-select-label">{label}</Select.Label>
        <Select.Trigger className="catalog-trigger">
          <Select.Value className="catalog-value">
            {selected?.label}
            {selected?.status && <Status status={selected.status} />}
          </Select.Value>
          <Select.Icon className="catalog-chevron">
            <ChevronDown size={16} />
          </Select.Icon>
        </Select.Trigger>
      </div>
      <Select.Portal>
        <Select.Positioner
          className="catalog-positioner"
          align="start"
          alignItemWithTrigger={false}
          sideOffset={6}
        >
          <Select.Popup className="catalog-popup">
            <div className="catalog-popup-label" aria-hidden="true">
              Select {label.toLowerCase()}
            </div>
            <Select.List className="catalog-options">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="catalog-option"
                >
                  <Select.ItemIndicator keepMounted className="catalog-check">
                    <Check size={16} />
                  </Select.ItemIndicator>
                  <Select.ItemText className="catalog-option-label">
                    {option.label}
                  </Select.ItemText>
                  {option.status && <Status status={option.status} />}
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

function Status({ status }: { status: NonNullable<CatalogOption['status']> }) {
  return (
    <span className="catalog-status" data-status={status}>
      {status}
    </span>
  )
}
