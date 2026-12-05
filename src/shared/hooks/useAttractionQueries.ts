// React Query hooks for attraction data management
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as attractionAPI from '@/services/attraction.service';
import { getRailwayNearbyAttractions } from '@/services/railway-api.service';
import { AttractionDetail } from '@/shared/types/attraction';
import { RateLimitError } from '@/shared/utils/retryAfter';

// Query keys for consistent cache management
export const attractionKeys = {
  all: ['attractions'] as const,
  lists: () => [...attractionKeys.all, 'list'] as const,
  list: (filters: Record<string, unknown> = {}) => [...attractionKeys.lists(), filters] as const,
  details: () => [...attractionKeys.all, 'detail'] as const,
  detail: (id: string) => [...attractionKeys.details(), id] as const,
};

// Hook to get attraction details with caching and error handling
export const useAttractionDetail = (id: string | undefined, options?: {
  enabled?: boolean;
  staleTime?: number;
  cacheTime?: number;
  refetchInterval?: number | false;
}) => {
  return useQuery({
    queryKey: attractionKeys.detail(id || ''),
    queryFn: ({ signal }) => {
      if (!id) throw new Error('Attraction ID is required');
      return attractionAPI.attractionService.getAttractionDetail(id, signal);
    },
    enabled: !!id && (options?.enabled !== false),
    staleTime: 0,
    refetchInterval: options?.refetchInterval ?? 30_000,
    gcTime: options?.cacheTime || 10 * 60 * 1000, // 10 minutes (was cacheTime in v4)
    retry: (failureCount, error) => {
      // Don't retry if attraction not found
      if (error instanceof RateLimitError || error.message.includes('not found')) return false;
      return failureCount < 2;
    },
    throwOnError: false, // Handle errors in component
    meta: {
      errorMessage: 'Failed to load attraction details'
    }
  });
};

// Hook to get list of attractions with filtering
export const useAttractions = (filters?: {
  page?: number;
  limit?: number;
  category?: string;
  province?: string;
  search?: string;
  sort?: 'latest' | 'rotation';
}, options?: {
  enabled?: boolean;
  staleTime?: number;
}) => {
  return useQuery({
    queryKey: attractionKeys.list(filters || {}),
    queryFn: ({ signal }) => attractionAPI.attractionService.getAttractions({ ...filters, signal }),
    enabled: options?.enabled !== false,
    staleTime: 0,
    refetchInterval: 30_000,
    gcTime: 8 * 60 * 1000, // 8 minutes
    retry: (count, error) => !(error instanceof RateLimitError) && count < 2,
    throwOnError: false,
    meta: {
      errorMessage: 'Failed to load attractions list'
    }
  });
};

// Fetch the complete matching catalogue across the Railway API's 50-row pages.
// This avoids silently hiding newer destinations in maps, categories and search.
export const useAllAttractions = (filters?: { category?: string; province?: string; search?: string }, options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: [...attractionKeys.lists(), 'all-pages', filters || {}],
    enabled: options?.enabled !== false,
    queryFn: async ({ signal }) => {
      const limit = 50;
      const first = await attractionAPI.attractionService.getAttractions({ ...filters, page: 1, limit, signal });
      const attractions = [...first.attractions];
      // Bound client-side work. Raise this bound only alongside a server-side
      // catalogue strategy; a partial catalogue must never appear complete.
      const maxPages = 20;
      let page = 2;
      while (attractions.length < first.total && page <= maxPages) {
        const next = await attractionAPI.attractionService.getAttractions({ ...filters, page, limit, signal });
        if (next.attractions.length === 0) throw new Error('Incomplete attractions catalogue');
        attractions.push(...next.attractions);
        page += 1;
      }
      if (attractions.length < first.total) throw new Error('Attractions catalogue exceeds available pages');
      return { attractions, total: first.total, page: 1, limit: attractions.length };
    },
    staleTime: 0,
    refetchInterval: 30_000,
    gcTime: 8 * 60 * 1000,
    retry: (count, error) => !(error instanceof RateLimitError) && count < 2,
    throwOnError: false,
  });
};

export const useNearbyAttractions = (location: { lat: number; lng: number } | null, radiusKm: number, excludeId?: string) => {
  return useQuery({
    queryKey: [...attractionKeys.all, 'nearby', location?.lat, location?.lng, radiusKm, excludeId],
    queryFn: ({ signal }) => {
      if (!location) throw new Error('Location is required');
      return getRailwayNearbyAttractions({ ...location, radiusKm, excludeId, signal });
    },
    enabled: !!location,
    staleTime: excludeId ? 30_000 : 0,
    // Return from a place detail using the existing Nearby result, when cached.
    refetchOnMount: Boolean(excludeId),
    refetchInterval: excludeId ? false : 30_000,
    retry: (count, error) => !(error instanceof RateLimitError) && count < 1,
  });
};

// Hook to manually invalidate and refetch attraction data
export const useInvalidateAttraction = () => {
  const queryClient = useQueryClient();
  
  return {
    // Invalidate specific attraction
    invalidateAttraction: async (id: string) => {
      await queryClient.invalidateQueries({
        queryKey: attractionKeys.detail(id),
        exact: true
      });
    },
    
    // Invalidate all attractions
    invalidateAllAttractions: async () => {
      await queryClient.invalidateQueries({
        queryKey: attractionKeys.all
      });
    },
    
    // Force refetch specific attraction
    refetchAttraction: async (id: string) => {
      await queryClient.refetchQueries({
        queryKey: attractionKeys.detail(id),
        exact: true
      });
    },
    
    // Clear cache and refetch
    resetAttractionCache: async (id?: string) => {
      if (id) {
        await queryClient.removeQueries({
          queryKey: attractionKeys.detail(id)
        });
        await queryClient.refetchQueries({
          queryKey: attractionKeys.detail(id)
        });
      } else {
        await queryClient.removeQueries({
          queryKey: attractionKeys.all
        });
        await queryClient.refetchQueries({
          queryKey: attractionKeys.all
        });
      }
    }
  };
};

// Hook for optimistic updates when data changes
export const useUpdateAttractionCache = () => {
  const queryClient = useQueryClient();
  
  return {
    // Update attraction in cache optimistically
    updateAttractionInCache: (id: string, updater: (old: AttractionDetail) => AttractionDetail) => {
      queryClient.setQueryData(
        attractionKeys.detail(id),
        (old: AttractionDetail | undefined) => {
          if (!old) return undefined;
          return updater(old);
        }
      );
    },
    
    // Update attraction image in cache
    updateAttractionImages: (id: string, newImages: string[]) => {
      queryClient.setQueryData(
        attractionKeys.detail(id),
        (old: AttractionDetail | undefined) => {
          if (!old) return undefined;
          return {
            ...old,
            images: newImages,
            lastUpdated: new Date().toISOString()
          };
        }
      );
    },
    
    // Update attraction details in cache
    updateAttractionDetails: (id: string, updates: Partial<AttractionDetail>) => {
      queryClient.setQueryData(
        attractionKeys.detail(id),
        (old: AttractionDetail | undefined) => {
          if (!old) return undefined;
          return {
            ...old,
            ...updates,
            lastUpdated: new Date().toISOString()
          };
        }
      );
    }
  };
};
