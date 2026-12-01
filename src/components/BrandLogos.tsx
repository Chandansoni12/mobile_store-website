import React from 'react';
import { BrandId } from '../types/store';

interface BrandLogoProps {
  brandId: BrandId;
  className?: string;
}

/**
 * Crisp Swiss-minimalist architectural SVG logos & wordmarks for each mobile brand.
 * Designed to stand boldly on the studio monoliths in the 3D carousel ring and 3x3 grid.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ brandId, className = 'w-full h-full' }) => {
  switch (brandId) {
    case 'apple':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          {/* Geometric Apple emblem */}
          <path
            d="M73.5 34.5C77.2 30 79.7 23.8 79 17.5C73.6 17.7 67 21.1 63.1 25.6C59.7 29.5 56.7 35.8 57.5 41.9C63.6 42.4 69.8 39 73.5 34.5Z"
            fill="currentColor"
          />
          <path
            d="M84.8 63.4C84.7 52.7 93.5 47.4 93.9 47.2C88.9 39.9 81.2 38.9 78.5 38.6C72 37.9 65.7 42.5 62.4 42.5C59 42.5 53.9 38.7 48.3 38.8C41.1 38.9 34.4 43 30.7 49.4C23.1 62.6 28.8 82.1 36.1 92.7C39.7 97.9 44 103.8 49.6 103.6C55.1 103.4 57.2 100.1 63.8 100.1C70.4 100.1 72.3 103.6 78 103.5C83.9 103.4 87.6 98.2 91.1 93C95.3 86.9 97 81 97.1 80.7C97 80.6 84.9 76 84.8 63.4Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'samsung':
      return (
        <svg viewBox="0 0 160 80" fill="none" className={className} aria-hidden="true">
          <ellipse
            cx="80"
            cy="40"
            rx="72"
            ry="25"
            transform="rotate(-9 80 40)"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <text
            x="80"
            y="47"
            textAnchor="middle"
            fill="currentColor"
            fontSize="21"
            fontWeight="700"
            letterSpacing="0.14em"
            fontFamily="Inter Tight, Helvetica Neue, Arial, sans-serif"
          >
            SAMSUNG
          </text>
        </svg>
      );

    case 'google':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <path
            d="M100.2 61.2C100.2 58.1 99.9 55.1 99.4 52.3H61V69.2H83C82 74.6 78.9 79.2 74.2 82.3V93.4H88.3C96.6 85.8 100.2 74.5 100.2 61.2Z"
            fill="currentColor"
          />
          <path
            d="M61 101C72.1 101 81.4 97.3 88.3 91L74.2 80C70.5 82.5 66.1 84.1 61 84.1C50.4 84.1 41.5 77 38.3 67.4H23.8V78.7C30.8 92.6 44.9 101 61 101Z"
            fill="currentColor"
            fillOpacity="0.82"
          />
          <path
            d="M38.3 67.4C37.5 64.9 37 62.2 37 59.5C37 56.8 37.5 54.1 38.3 51.6V40.3H23.8C20.8 46.2 19.1 52.7 19.1 59.5C19.1 66.3 20.8 72.8 23.8 78.7L38.3 67.4Z"
            fill="currentColor"
            fillOpacity="0.58"
          />
          <path
            d="M61 34.9C67.1 34.9 72.5 37 76.8 41.1L88.6 29.3C81.4 22.6 72.1 18 61 18C44.9 18 30.8 26.4 23.8 40.3L38.3 51.6C41.5 42 50.4 34.9 61 34.9Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'oneplus':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          {/* Square frame with cut top-right corner for plus */}
          <path
            d="M24 24H76V33H33V87H87V48H96V96H24V24Z"
            fill="currentColor"
          />
          {/* Plus sign top right */}
          <path d="M87 18H96V29H107V38H96V49H87V38H76V29H87V18Z" fill="currentColor" />
          {/* Number 1 inside */}
          <path d="M57 45H66V78H57V53H50V46.5L57 45Z" fill="currentColor" />
        </svg>
      );

    case 'nothing':
      return (
        <svg viewBox="0 0 160 80" fill="none" className={className} aria-hidden="true">
          {/* Iconic dot-matrix N O T H I N G monogram & ring */}
          <g fill="currentColor">
            {/* Dot-matrix stylized mark: ( N ) */}
            <circle cx="32" cy="24" r="3" />
            <circle cx="32" cy="34" r="3" />
            <circle cx="32" cy="44" r="3" />
            <circle cx="32" cy="54" r="3" />
            <circle cx="42" cy="31" r="3" />
            <circle cx="52" cy="41" r="3" />
            <circle cx="62" cy="24" r="3" />
            <circle cx="62" cy="34" r="3" />
            <circle cx="62" cy="44" r="3" />
            <circle cx="62" cy="54" r="3" />
            {/* Ring glyph */}
            <circle cx="104" cy="39" r="16" fill="none" stroke="currentColor" strokeWidth="3.5" strokeDasharray="4 4" />
            <circle cx="104" cy="39" r="5" />
            <circle cx="128" cy="24" r="3" />
            <circle cx="128" cy="54" r="3" />
          </g>
        </svg>
      );

    case 'xiaomi':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          {/* Squircle frame */}
          <rect
            x="16"
            y="16"
            width="88"
            height="88"
            rx="24"
            stroke="currentColor"
            strokeWidth="5"
          />
          {/* MI geometric mark */}
          <path
            d="M36 78V44H62C68.5 44 72 47.5 72 54V78H63.5V54.5C63.5 52 62 51 59.5 51H44.5V78H36Z"
            fill="currentColor"
          />
          <rect x="50" y="57" width="8" height="21" fill="currentColor" />
          <rect x="78" y="44" width="8.5" height="34" fill="currentColor" />
        </svg>
      );

    case 'sony':
      return (
        <svg viewBox="0 0 160 80" fill="none" className={className} aria-hidden="true">
          <line x1="20" y1="20" x2="140" y2="20" stroke="currentColor" strokeWidth="1.5" />
          <text
            x="80"
            y="50"
            textAnchor="middle"
            fill="currentColor"
            fontSize="30"
            fontWeight="600"
            letterSpacing="0.22em"
            fontFamily="Georgia, Times New Roman, serif"
          >
            SONY
          </text>
          <line x1="20" y1="62" x2="140" y2="62" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'motorola':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <circle cx="60" cy="60" r="45" stroke="currentColor" strokeWidth="4.5" />
          {/* Iconic batwing M */}
          <path
            d="M32 84L47 33L60 66L73 33L88 84H80C78.2 75 74.5 67 69.5 67C65 67 62 72 60 77C58 72 55 67 50.5 67C45.5 67 41.8 75 40 84H32Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'asus':
      return (
        <svg viewBox="0 0 160 80" fill="none" className={className} aria-hidden="true">
          {/* Sharp angular technical wordmark */}
          <path
            d="M22 54L34 26H43L52 54H44L41.8 46H29.5L26 54H22ZM32 40H40L36.5 30L32 40Z"
            fill="currentColor"
          />
          <path
            d="M57 46C57 51 61 54 68 54H77C83 54 87 50.8 87 45.8C87 41 83.5 38.2 76.5 37.5L68 36.6C65 36.2 64 35 64 33.4C64 31.6 65.5 30.5 68.5 30.5H84V25.5H67.5C61 25.5 57.2 28.8 57.2 33.8C57.2 38.8 60.8 41.4 67.5 42.1L75.5 43C78.8 43.4 80 44.5 80 46.2C80 48.2 78.2 49.2 75 49.2H57V46Z"
            fill="currentColor"
          />
          <path
            d="M93 26H100.5V43.5C100.5 47.4 102.8 49.2 106.8 49.2C110.8 49.2 113 47.4 113 43.5V26H120.5V44C120.5 50.8 115.5 54.5 106.8 54.5C98.1 54.5 93 50.8 93 44V26Z"
            fill="currentColor"
          />
          <path
            d="M126 46C126 51 130 54 137 54H144C150 54 154 50.8 154 45.8C154 41 150.5 38.2 143.5 37.5L136 36.6C133 36.2 132 35 132 33.4C132 31.6 133.5 30.5 136.5 30.5H151V25.5H135.5C129 25.5 125.2 28.8 125.2 33.8C125.2 38.8 128.8 41.4 135.5 42.1L142.5 43C145.8 43.4 147 44.5 147 46.2C147 48.2 145.2 49.2 142 49.2H126V46Z"
            fill="currentColor"
          />
        </svg>
      );
  }
};
