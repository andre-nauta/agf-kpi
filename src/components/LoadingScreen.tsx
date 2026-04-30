"use client";

import React from 'react';
import boonsLogo from '@/assets/boons-markt-logo.png';

interface LoadingScreenProps {
  message?: string;
}

export const LoadingScreen = ({ message = "Data wordt verwerkt..." }: LoadingScreenProps) => {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm animate-in fade-in duration-500">
      <div className="relative">
        {/* Animated outer ring */}
        <div className="absolute -inset-4 rounded-full border-2 border-primary/20 border-t-primary animate-spin duration-1000"></div>
        
        {/* The Logo with a pulse and subtle rotation effect */}
        <div className="relative bg-white p-4 rounded-2xl shadow-xl animate-pulse">
          <img 
            src={boonsLogo} 
            alt="Boon's Markt" 
            className="h-12 w-auto animate-[spin_3s_linear_infinite]" 
            style={{ animationDirection: 'reverse' }}
          />
        </div>
      </div>
      
      <div className="mt-8 text-center">
        <p className="text-sm font-bold tracking-widest uppercase text-primary animate-bounce">
          {message}
        </p>
        <p className="text-[10px] text-muted-foreground mt-2 max-w-[200px]">
          We berekenen de verkoopcijfers voor het hele jaar. Dit kan even duren bij veel data.
        </p>
      </div>
    </div>
  );
};