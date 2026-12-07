import { useState, useCallback, useRef } from "react";
import {
  Alert,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  Share,
  StatusBar,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Image, ImageSource, ImageContentPosition } from "expo-image";
import { File, Paths } from "expo-file-system";
import {
  Zoomable,
  type ZoomableRef,
} from "@likashefqet/react-native-image-zoom";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Download, X } from "lucide-react-native";
import { Button, Spinner } from "heroui-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");

interface ZoomableImageProps {
  source: ImageSource;
  style?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  contentFit?: "cover" | "contain" | "fill" | "none" | "scale-down";
  contentPosition?: ImageContentPosition;
  transition?: number;
  cachePolicy?: "none" | "disk" | "memory" | "memory-disk";
  onLoad?: () => void;
  onError?: () => void;
  disabled?: boolean;
  allowDownload?: boolean;
}

/**
 * ZoomableImage - A reusable image component that opens fullscreen with pinch-to-zoom on tap.
 * Uses expo-image for thumbnail and @likashefqet/react-native-image-zoom for fullscreen viewer.
 * Features: pinch-to-zoom, double-tap zoom, swipe to close (only when not zoomed), proper pan boundaries.
 */
export function ZoomableImage({
  source,
  style,
  containerStyle,
  contentFit = "cover",
  contentPosition,
  transition = 200,
  cachePolicy = "memory-disk",
  onLoad,
  onError,
  disabled = false,
  allowDownload = true,
}: ZoomableImageProps) {
  const [isViewerVisible, setIsViewerVisible] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const insets = useSafeAreaInsets();
  const zoomableRef = useRef<ZoomableRef>(null);
  const isZoomed = useSharedValue(false);

  // For swipe-to-close gesture
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);

  const handlePress = useCallback(() => {
    if (!disabled) {
      // Reset values before showing
      zoomableRef.current?.reset();
      translateY.value = 0;
      opacity.value = 0;
      isZoomed.value = false;
      setIsViewerVisible(true);
      // Fade in after modal is visible
      requestAnimationFrame(() => {
        opacity.value = withTiming(1, { duration: 200 });
      });
    }
  }, [disabled, isZoomed, opacity, translateY]);

  // Immediate close (called after animation completes)
  const closeModal = useCallback(() => {
    zoomableRef.current?.reset();
    setIsViewerVisible(false);
    isZoomed.value = false;
  }, [isZoomed]);

  // Animated close (for close button)
  const handleClose = useCallback(() => {
    opacity.value = withTiming(0, { duration: 200 }, () => {
      scheduleOnRN(closeModal);
    });
  }, [opacity, closeModal]);

  const updateZoomState = useCallback(
    (zoomed: boolean) => {
      isZoomed.value = zoomed;
    },
    [isZoomed],
  );

  // Extract URI from source for the image viewer
  const getImageUri = (): string => {
    if (typeof source === "string") {
      return source;
    }
    if (typeof source === "object" && source !== null && "uri" in source) {
      return source.uri || "";
    }
    return "";
  };

  const imageUri = getImageUri();

  const handleDownload = async () => {
    if (!imageUri || isDownloading) return;
    setIsDownloading(true);
    try {
      let localUri = imageUri;
      if (!imageUri.startsWith("file://")) {
        const targetFile = new File(Paths.cache, `feelchat-${Date.now()}.jpg`);
        const downloaded = await File.downloadFileAsync(imageUri, targetFile, {
          idempotent: true,
        });
        localUri = downloaded.uri;
      }
      await Share.share(
        Platform.OS === "ios"
          ? { url: localUri }
          : { message: imageUri, url: localUri },
      );
    } catch {
      Alert.alert("Download failed", "Could not save this image right now.");
    } finally {
      setIsDownloading(false);
    }
  };

  // Swipe-to-close gesture (only when not zoomed)
  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      if (!isZoomed.value) {
        translateY.value = e.translationY;
        opacity.value = Math.max(0.5, 1 - Math.abs(e.translationY) / 400);
      }
    })
    .onEnd((e) => {
      if (!isZoomed.value && Math.abs(e.translationY) > 100) {
        // Close if swiped far enough (up or down)
        opacity.value = withTiming(0, { duration: 150 });
        translateY.value = withTiming(
          e.translationY > 0 ? screenHeight : -screenHeight,
          { duration: 150 },
          () => {
            scheduleOnRN(closeModal);
          },
        );
      } else {
        // Snap back
        translateY.value = withSpring(0);
        opacity.value = withSpring(1);
      }
    });

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const animatedBackgroundStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View collapsable={false}>
      <Pressable
        onPress={handlePress}
        style={containerStyle}
        disabled={disabled}
      >
        <Image
          source={source}
          style={style}
          contentFit={contentFit}
          contentPosition={contentPosition}
          transition={transition}
          cachePolicy={cachePolicy}
          onLoad={onLoad}
          onError={onError}
        />
      </Pressable>

      {imageUri ? (
        <Modal
          visible={isViewerVisible}
          transparent
          animationType="none"
          statusBarTranslucent
          onRequestClose={handleClose}
        >
          <StatusBar barStyle="light-content" backgroundColor="black" />
          <GestureDetector gesture={panGesture}>
            <Animated.View style={{ flex: 1 }}>
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    width: "100%",
                    height: "100%",
                    backgroundColor: "black",
                  },
                  animatedBackgroundStyle,
                ]}
              />
              <Animated.View style={[{ flex: 1 }, animatedContainerStyle]}>
                <Zoomable
                  ref={zoomableRef}
                  minScale={1}
                  maxScale={5}
                  doubleTapScale={3}
                  isSingleTapEnabled
                  isDoubleTapEnabled
                  onInteractionStart={() => updateZoomState(true)}
                  onResetAnimationEnd={() => updateZoomState(false)}
                  onDoubleTap={(zoomType) => {
                    updateZoomState(zoomType === "ZOOM_IN");
                  }}
                  onProgrammaticZoom={(zoomType) => {
                    updateZoomState(zoomType === "ZOOM_IN");
                  }}
                  style={{ flex: 1 }}
                >
                  <Image
                    source={{ uri: imageUri }}
                    style={{ width: screenWidth, height: screenHeight }}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                  />
                </Zoomable>
              </Animated.View>

              {/* Close button (top-left) */}
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    top: insets.top + 8,
                    left: 16,
                    zIndex: 100,
                  },
                  animatedBackgroundStyle,
                ]}
              >
                <Button
                  variant="tertiary"
                  size="sm"
                  isIconOnly
                  style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
                  onPress={handleClose}
                >
                  <X size={24} color="#fff" />
                </Button>
              </Animated.View>

              {/* Download button (top-right) */}
              {allowDownload && imageUri ? (
                <Animated.View
                  style={[
                    {
                      position: "absolute",
                      top: insets.top + 8,
                      right: 16,
                      zIndex: 100,
                    },
                    animatedBackgroundStyle,
                  ]}
                >
                  <Button
                    variant="tertiary"
                    size="sm"
                    isIconOnly
                    style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
                    isDisabled={isDownloading}
                    onPress={() => void handleDownload()}
                    accessibilityLabel="Download image"
                  >
                    {isDownloading ? (
                      <Spinner size="sm" color="#fff" />
                    ) : (
                      <Download size={20} color="#fff" />
                    )}
                  </Button>
                </Animated.View>
              ) : null}
            </Animated.View>
          </GestureDetector>
        </Modal>
      ) : null}
    </View>
  );
}

export default ZoomableImage;
