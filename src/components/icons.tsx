/**
 * App icon set, built on Lucide (https://lucide.dev, ISC license).
 *
 * Import icons from here instead of from "lucide-react-native" directly so the
 * whole app uses the same icon for the same action.
 *
 *   import { SaveIcon, LikeIcon } from "../components/icons"; // path relative to src/app
 *   <LikeIcon size={24} color="#e11d48" />
 *
 * Every icon accepts Lucide props: size, color, strokeWidth, fill, etc.
 * A "filled" state (e.g. liked / saved) can be shown with fill={color}.
 */
export {
  Bookmark as SaveIcon,
  Plus as CreateStoryIcon,
  Check as CheckIcon,
  CircleAlert as AlertIcon,
  User as UserIcon,
  House as HomeIcon,
  Heart as LikeIcon,
  Bell as NotificationIcon,
  ChevronLeft as BackIcon,
  ImagePlus as UploadPhotoIcon,
  Mic as MicIcon,
  MessageSquare as CommentIcon,
  Pause as PauseIcon,
  Play as PlayIcon,
  RotateCcw as SkipBackIcon,
  RotateCw as SkipForwardIcon,
  RefreshCw as RefreshIcon,
  Square as StopRecordingIcon,
  NotebookPen as NotesIcon,
  PenLine as WriteIcon,
  Send as SendIcon,
  Reply as ReplyIcon,
  Trash as TrashIcon,
  Compass as ExploreIcon,
  Ellipsis as MoreIcon,
  Settings as SettingsIcon,
  FileText as TranscriptIcon,
  X as CloseIcon,
  Search as SearchIcon,
  Lock as LockIcon,
  Maximize2 as ExpandIcon,
  Minimize2 as CollapseIcon,
  Flag as ReportIcon,
  ChevronRight as ForwardIcon,
} from "lucide-react-native";

export type { LucideIcon, LucideProps as IconProps } from "lucide-react-native";

// Custom icons (not from Lucide)
export { StarIcon, type StarIconProps } from "./StarIcon";
