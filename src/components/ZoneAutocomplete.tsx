import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { LatLngPoint } from '../types';

export interface SelectedPlaceResult {
  name: string;
  address: string;
  location: LatLngPoint;
}

interface Props {
  placeholder?: string;
  initialValue?: string;
  onSelect: (result: SelectedPlaceResult) => void;
  locationBias?: LatLngPoint | null;
}

export function ZoneAutocomplete({
  placeholder = 'Rechercher une adresse ou un lieu…',
  initialValue = '',
  onSelect,
  locationBias,
}: Props) {
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const biasLat = locationBias?.lat ?? null;
  const biasLng = locationBias?.lng ?? null;

  const trimmed = query.trim();

  useEffect(() => {
    setQuery(initialValue);
  }, [initialValue]);

  useEffect(() => {
    if (!placesLib || !isOpen) return;

    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${biasLat ?? ''},${biasLng ?? ''}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        language: 'fr',
        sessionToken: sessionTokenRef.current,
        ...(biasLat != null && biasLng != null
          ? {
              locationBias: {
                center: { lat: biasLat, lng: biasLng },
                radius: 25000,
              },
            }
          : {}),
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError('Impossible de charger les suggestions d’adresses.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, biasLat, biasLng, isOpen, retryCount]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const pred = suggestion.placePrediction;
    if (!pred) return;

    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      if (!place.location) {
        setError('Coordonnées introuvables pour ce lieu.');
        return;
      }
      const addr = place.formattedAddress || pred.text.text;
      const name = place.displayName || pred.mainText?.text || addr.split(',')[0];
      setQuery(addr);
      setIsOpen(false);
      onSelect({
        name,
        address: addr,
        location: { lat: place.location.lat(), lng: place.location.lng() },
      });
      resetSession();
    } catch (err: unknown) {
      console.error('Place fetchFields error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setError('Impossible de récupérer les coordonnées de ce lieu.');
    }
  };

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75] bg-white"
        />
        {isLoading ? (
          <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resetSession();
              setError(null);
            }}
            aria-label="Effacer la recherche"
            className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {error && (
        <div role="alert" className="mt-1.5 flex items-center justify-between text-xs text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setError(null);
              setRetryCount((c) => c + 1);
            }}
            className="underline font-medium cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#0B6E75] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {pred.mainText?.text || pred.text.text}
                    </p>
                    {pred.secondaryText?.text && (
                      <p className="text-xs text-slate-500 truncate">{pred.secondaryText.text}</p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
