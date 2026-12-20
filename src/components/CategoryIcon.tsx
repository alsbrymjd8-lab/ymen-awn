import {
  Grid2x2,
  HardHat,
  MoreHorizontal,
  Paintbrush,
  PanelTop,
  Sparkles,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import type { ServiceCategory } from '../types';

interface CategoryIconProps {
  name: ServiceCategory['iconName'];
  className?: string;
}

export function CategoryIcon({ name, className = 'w-6 h-6' }: CategoryIconProps) {
  switch (name) {
    case 'Paintbrush':
      return <Paintbrush className={className} />;
    case 'Grid2x2':
      return <Grid2x2 className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'PanelTop':
      return <PanelTop className={className} />;
    case 'Trash2':
      return <Trash2 className={className} />;
    case 'HardHat':
      return <HardHat className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    default:
      return <MoreHorizontal className={className} />;
  }
}
