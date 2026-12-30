import React, { useEffect, useState } from 'react';

interface AppIconProps {
  name: string;
  iconUrl?: string | null;
  size?: number;
}

export const AppIcon: React.FC<AppIconProps> = ({ name, iconUrl, size = 50 }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  if (iconUrl && !failed) {
    return (
      <div
        className="app-icon-box"
        style={{ width: size, height: size, minWidth: size }}
      >
        <img
          src={iconUrl}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className="app-icon-box fallback"
      style={{ width: size, height: size, minWidth: size }}
      aria-hidden="true"
    >
      <span>{initials || 'B'}</span>
      <i className="app-icon-dot" />
    </div>
  );
};
