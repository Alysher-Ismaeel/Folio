import {
  BookOpen,
  Bookmark,
  Briefcase,
  Compass,
  Feather,
  FlaskConical,
  Folder,
  Heart,
  Layers,
  Lightbulb,
} from 'lucide-react';

interface NotebookIconProps {
  icon?: string | null;
  color?: string | null;
  className?: string;
  strokeWidth?: number;
}

export function NotebookIcon({ icon, color, className = 'w-3.5 h-3.5 shrink-0', strokeWidth = 1.6 }: NotebookIconProps) {
  const style = color ? { color } : undefined;
  switch (icon) {
    case 'briefcase':
      return <Briefcase className={className} strokeWidth={strokeWidth} style={style} />;
    case 'lightbulb':
      return <Lightbulb className={className} strokeWidth={strokeWidth} style={style} />;
    case 'compass':
      return <Compass className={className} strokeWidth={strokeWidth} style={style} />;
    case 'layers':
      return <Layers className={className} strokeWidth={strokeWidth} style={style} />;
    case 'feather':
      return <Feather className={className} strokeWidth={strokeWidth} style={style} />;
    case 'flask':
      return <FlaskConical className={className} strokeWidth={strokeWidth} style={style} />;
    case 'heart':
      return <Heart className={className} strokeWidth={strokeWidth} style={style} />;
    case 'bookmark':
      return <Bookmark className={className} strokeWidth={strokeWidth} style={style} />;
    case 'folder':
      return <Folder className={className} strokeWidth={strokeWidth} style={style} />;
    case 'book':
    default:
      return <BookOpen className={className} strokeWidth={strokeWidth} style={style} />;
  }
}
