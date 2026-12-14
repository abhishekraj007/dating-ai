import { useToast } from "heroui-native";
import {
  CompactToast,
  type CompactToastTone,
} from "@/components/ui/compact-toast";

export interface ShowAppToastOptions {
  message: string;
  avatarUrl?: string | null;
  tone?: CompactToastTone;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
}

export function useAppToast() {
  const { toast } = useToast();

  const showToast = ({
    message,
    avatarUrl,
    tone = "default",
    duration = 2800,
    actionLabel,
    onAction,
  }: ShowAppToastOptions) => {
    toast.hide("all");
    toast.show({
      duration,
      component: (props) => (
        <CompactToast
          {...props}
          message={message}
          avatarUrl={avatarUrl}
          tone={tone}
          actionLabel={actionLabel}
          onAction={onAction}
        />
      ),
    });
  };

  const hideAllToasts = () => {
    toast.hide("all");
  };

  return {
    showToast,
    hideAllToasts,
  };
}
