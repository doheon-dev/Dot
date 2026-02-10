import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  SafeAreaView,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import Constants from 'expo-constants';

WebBrowser.maybeCompleteAuthSession();

const landingHighlights = [
  'Capture notes with text and images',
  'Search your archive in seconds',
  'Toggle dark/light without losing context',
];

export default function App() {
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [userInfo, setUserInfo] = useState(null);

  const cursorVisible = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef(null);
  const isMounted = useRef(false);
  const inputRef = useRef(null);

  const expoConfig = Constants.expoConfig ?? Constants.manifest ?? {};
  const googleExtra = expoConfig.extra ?? {};
  const [request, response, promptAsync] = Google.useAuthRequest({
    expoClientId: googleExtra.googleExpoClientId ?? 'YOUR_EXPO_CLIENT_ID',
    iosClientId: googleExtra.googleIosClientId ?? 'YOUR_IOS_CLIENT_ID',
    androidClientId: googleExtra.googleAndroidClientId ?? 'YOUR_ANDROID_CLIENT_ID',
    webClientId: googleExtra.googleWebClientId ?? 'YOUR_WEB_CLIENT_ID',
    scopes: ['profile', 'email'],
  });

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem('theme');
        if (savedTheme !== null) {
          setIsDarkMode(savedTheme === 'dark');
        }
      } catch (error) {
        console.error('Failed to load theme', error);
      }
    };

    loadTheme();
  }, []);

  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(cursorVisible, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(cursorVisible, { toValue: 0, duration: 500, useNativeDriver: true }),
      ])
    );

    blink.start();

    return () => {
      blink.stop();
    };
  }, [cursorVisible]);

  useEffect(() => {
    const loadMessages = async () => {
      try {
        const savedMessages = await AsyncStorage.getItem('messages');
        if (savedMessages) {
          setMessages(JSON.parse(savedMessages));
        }
      } catch (error) {
        console.error('Failed to load messages.', error);
      }
    };

    loadMessages();
  }, []);

  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }

    const saveMessages = async () => {
      try {
        await AsyncStorage.setItem('messages', JSON.stringify(messages));
      } catch (error) {
        console.error('Failed to save messages.', error);
      }
    };

    saveMessages();
  }, [messages]);

  useEffect(() => {
    if (response?.type === 'success') {
      const accessToken = response.authentication?.accessToken;
      if (!accessToken) {
        setIsAuthenticating(false);
        return;
      }

      (async () => {
        try {
          const profileResponse = await fetch('https://www.googleapis.com/userinfo/v2/me', {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          });

          if (!profileResponse.ok) {
            throw new Error('Failed to fetch user profile');
          }

          const profile = await profileResponse.json();
          setUserInfo(profile);
          setIsLoggedIn(true);
        } catch (error) {
          console.error('Google login failed', error);
          Alert.alert('Login failed', 'Unable to authenticate with Google. Please try again.');
        } finally {
          setIsAuthenticating(false);
        }
      })();
    } else if (response?.type === 'error' || response?.type === 'dismiss') {
      setIsAuthenticating(false);
    }
  }, [response]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });

    if (!result.canceled) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  const sendMessage = () => {
    const trimmedText = text.trim();
    if (trimmedText || selectedImage) {
      if (editingMessageId) {
        setMessages(prevMessages =>
          prevMessages.map(msg => (msg.id === editingMessageId ? { ...msg, text: trimmedText } : msg))
        );
        setEditingMessageId(null);
      } else {
        const newMessage = {
          id: Date.now().toString(),
          text: trimmedText,
          image: selectedImage,
          createdAt: new Date().toISOString(),
        };
        setMessages(prevMessages => [...prevMessages, newMessage]);
      }

      setText('');
      setSelectedImage(null);
    }
  };

  const handleLongPress = (id, currentText) => {
    Alert.alert(
      'Note actions',
      'Choose an option for this note.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Edit',
          onPress: () => {
            setEditingMessageId(id);
            setText(currentText ?? '');
            inputRef.current?.focus();
          },
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setMessages(prevMessages => prevMessages.filter(msg => msg.id !== id));
            if (editingMessageId === id) {
              setEditingMessageId(null);
              setText('');
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const toggleTheme = () => {
    const nextMode = !isDarkMode;
    setIsDarkMode(nextMode);
    AsyncStorage.setItem('theme', nextMode ? 'dark' : 'light');
  };

  const handleGoogleSignIn = async () => {
    if (!request) {
      return;
    }

    setIsAuthenticating(true);
    await promptAsync({ useProxy: true });
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setUserInfo(null);
  };

  const filteredMessages = messages.filter(msg =>
    (msg.text ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const theme = {
    bg: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    sub: isDarkMode ? '#B0BEC5' : '#666666',
    logo: isDarkMode ? '#BB86FC' : '#6200EE',
    searchBg: isDarkMode ? '#1f1f1f' : '#f2f2f2',
    bubbleBg: isDarkMode ? '#1f1f1f' : '#ececec',
    input: isDarkMode ? '#E0E0E0' : '#111111',
    placeholder: isDarkMode ? '#666666' : '#999999',
    cursor: isDarkMode ? '#BB86FC' : '#6200EE',
  };

  const landingBackground = isDarkMode ? '#04080F' : '#F7F7FB';
  const landingTextColor = isDarkMode ? '#F6F9FF' : '#1A1A1A';

  if (!isLoggedIn) {
    return (
      <SafeAreaView style={[styles.landingContainer, { backgroundColor: landingBackground }]}>
        <View style={styles.landingHeader}>
          <Text style={[styles.logo, { color: landingTextColor }]}>dot</Text>
          <Text style={[styles.landingSubtitle, { color: landingTextColor }]}>
            Notes, synced to your Google identity. Log in to continue.
          </Text>
        </View>

        <View style={styles.landingHighlights}>
          {landingHighlights.map(point => (
            <View key={point} style={styles.highlightRow}>
              <View style={styles.highlightDot} />
              <Text style={[styles.highlightText, { color: landingTextColor }]}>{point}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.googleButton, { backgroundColor: isDarkMode ? '#4285f4' : '#4285f4' }]}
          onPress={handleGoogleSignIn}
          disabled={!request || isAuthenticating}
          activeOpacity={0.8}
        >
          {isAuthenticating ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.googleButtonText}>Sign in with Google</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={toggleTheme} style={styles.landingThemeToggle}>
          <Text style={{ color: landingTextColor }}>{isDarkMode ? 'Switch to light' : 'Switch to dark'}</Text>
        </TouchableOpacity>

        <Text style={[styles.landingFootnote, { color: landingTextColor }]}>
          Google login is required before the dashboard unlocks your notes.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={toggleTheme} style={styles.themeButton}>
          <Text style={{ fontSize: 18, color: theme.sub }}>{isDarkMode ? 'Light' : 'Dark'}</Text>
        </TouchableOpacity>
        <View style={styles.logoGroup}>
          <Text style={[styles.logo, { color: theme.logo }]}>dot</Text>
          <Text style={[styles.subText, { color: theme.sub }]}>Simple but professional notes</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {userInfo && (
        <View style={styles.userRow}>
          <Text style={[styles.userText, { color: theme.sub }]}>Logged in as {userInfo.name}</Text>
        </View>
      )}

      <View style={[styles.searchContainer, { backgroundColor: theme.searchBg }]}>
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search notes..."
          placeholderTextColor={theme.placeholder}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <FlatList
        ref={flatListRef}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={filteredMessages}
        keyExtractor={item => item.id}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const messageDate = new Date(item.createdAt);
          const timeString = `${String(messageDate.getHours()).padStart(2, '0')}:${String(
            messageDate.getMinutes()
          ).padStart(2, '0')}`;

          return (
            <View style={styles.messageRow}>
              <Text style={styles.timestampText}>{timeString}</Text>
              <TouchableOpacity
                style={[styles.bubble, { backgroundColor: theme.bubbleBg }]}
                onLongPress={() => handleLongPress(item.id, item.text)}
                activeOpacity={0.8}
              >
                {item.image && (
                  <Image
                    source={{ uri: item.image }}
                    style={[styles.messageImage, item.text ? { marginBottom: 5 } : null]}
                  />
                )}
                {item.text ? <Text style={[styles.bubbleText, { color: theme.text }]}>{item.text}</Text> : null}
              </TouchableOpacity>
            </View>
          );
        }}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inputContainer}
      >
        {selectedImage && (
          <View style={styles.imagePreviewContainer}>
            <Image source={{ uri: selectedImage }} style={styles.previewImage} />
            <TouchableOpacity onPress={() => setSelectedImage(null)} style={styles.removeImageButton}>
              <Text style={styles.removeImageText}>Remove</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.inputWrapper}>
          <TouchableOpacity onPress={pickImage} style={styles.imageButton}>
            <Text style={{ fontSize: 24, color: theme.logo }}>+</Text>
          </TouchableOpacity>
          <TextInput
            ref={inputRef}
            style={[styles.input, { color: theme.input }]}
            placeholder="Note anything..."
            placeholderTextColor={theme.placeholder}
            value={text}
            onChangeText={setText}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
            blurOnSubmit={false}
            autoFocus
          />
          <Animated.Text style={[styles.cursor, { opacity: cursorVisible, color: theme.cursor }]}>.</Animated.Text>
        </View>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        <Text style={styles.footerText}>English / 한국어</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  landingContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  landingHeader: {
    marginBottom: 24,
  },
  landingSubtitle: {
    fontSize: 16,
    marginTop: 6,
    lineHeight: 22,
  },
  landingHighlights: {
    marginBottom: 40,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  highlightDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34c759',
    marginRight: 10,
  },
  highlightText: {
    fontSize: 16,
  },
  googleButton: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  googleButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  landingThemeToggle: {
    alignSelf: 'flex-end',
    marginBottom: 16,
  },
  landingFootnote: {
    fontSize: 13,
    textAlign: 'center',
  },
  header: {
    paddingHorizontal: 20,
    marginTop: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeButton: {
    padding: 6,
  },
  logoGroup: {
    alignItems: 'center',
  },
  logo: {
    fontSize: 36,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  subText: {
    fontSize: 12,
    marginTop: 4,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#888',
    borderRadius: 16,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  logoutText: {
    fontSize: 12,
    color: '#888',
  },
  userRow: {
    marginTop: 12,
    paddingHorizontal: 20,
  },
  userText: {
    fontSize: 14,
  },
  searchContainer: {
    marginTop: 20,
    marginHorizontal: 20,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  searchInput: {
    fontSize: 14,
    height: 36,
  },
  list: {
    flex: 1,
    marginTop: 10,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    marginBottom: 10,
  },
  bubble: {
    padding: 12,
    borderRadius: 12,
    maxWidth: '80%',
  },
  messageImage: {
    width: 200,
    height: 150,
    borderRadius: 8,
  },
  bubbleText: {
    fontSize: 16,
  },
  timestampText: {
    fontSize: 12,
    marginRight: 8,
    marginBottom: 5,
    color: '#999',
  },
  inputContainer: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#6200EE',
    paddingBottom: 8,
  },
  imageButton: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 18,
  },
  cursor: {
    fontSize: 24,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  footer: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  footerText: {
    fontSize: 12,
    color: '#444',
  },
  imagePreviewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  previewImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  removeImageButton: {
    marginLeft: 10,
    backgroundColor: '#444',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  removeImageText: {
    color: '#fff',
    fontSize: 12,
  },
});
