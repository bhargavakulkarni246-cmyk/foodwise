import React, { createContext, useCallback, useContext, useState } from 'react';

export interface InventoryFilterRequest {
  query?: string;
  category?: string;
  status?: 'All' | 'Expiring Soon' | 'Expired' | 'Fresh';
  nonce: number;
}

export interface SurplusTabRequest {
  tab: 'surplus' | 'ngos' | 'donations';
  nonce: number;
}

interface VoiceContextValue {
  isOpen: boolean;
  openAssistant: () => void;
  closeAssistant: () => void;
  isCameraOpen: boolean;
  openCamera: () => void;
  closeCamera: () => void;
  inventoryFilterReq: InventoryFilterRequest | null;
  requestInventoryFilter: (filter: Omit<InventoryFilterRequest, 'nonce'>) => void;
  surplusTabReq: SurplusTabRequest | null;
  requestSurplusTab: (tab: 'surplus' | 'ngos' | 'donations') => void;
}

const VoiceContext = createContext<VoiceContextValue | undefined>(undefined);

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [inventoryFilterReq, setInventoryFilterReq] = useState<InventoryFilterRequest | null>(null);
  const [surplusTabReq, setSurplusTabReq] = useState<SurplusTabRequest | null>(null);

  const openAssistant = useCallback(() => setIsOpen(true), []);
  const closeAssistant = useCallback(() => setIsOpen(false), []);
  const openCamera = useCallback(() => setIsCameraOpen(true), []);
  const closeCamera = useCallback(() => setIsCameraOpen(false), []);

  const requestInventoryFilter = useCallback((filter: Omit<InventoryFilterRequest, 'nonce'>) => {
    setInventoryFilterReq({ ...filter, nonce: Date.now() });
  }, []);

  const requestSurplusTab = useCallback((tab: 'surplus' | 'ngos' | 'donations') => {
    setSurplusTabReq({ tab, nonce: Date.now() });
  }, []);

  return (
    <VoiceContext.Provider
      value={{
        isOpen,
        openAssistant,
        closeAssistant,
        isCameraOpen,
        openCamera,
        closeCamera,
        inventoryFilterReq,
        requestInventoryFilter,
        surplusTabReq,
        requestSurplusTab,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) throw new Error('useVoice must be used inside VoiceProvider');
  return ctx;
}
