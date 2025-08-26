class JamendoService {
    constructor() {
        this.clientId = 'ee17899d'; 
        this.baseUrl = 'https://api.jamendo.com/v3.0';
        this.isConnected = false;
    }

    async testConnection() {
        try {
            const response = await fetch(`${this.baseUrl}/tracks/?client_id=${this.clientId}&format=json&limit=1`);
            if (response.ok) {
                this.isConnected = true;
                return true;
            }
        } catch (error) {
            console.error('Jamendo connection failed:', error);
        }
        return false;
    }

    async searchTracks(query, options = {}) {
        const params = new URLSearchParams({
            client_id: this.clientId,
            format: 'json',
            limit: options.limit || 20,
            offset: options.offset || 0,
            search: query,
            include: 'musicinfo',
            imagesize: '300'
        });

        if (options.tags) params.append('tags', options.tags);
        if (options.speed) params.append('speed', options.speed);
        if (options.durationbetween) params.append('durationbetween', options.durationbetween);

        try {
            const response = await fetch(`${this.baseUrl}/tracks/?${params}`);
            const data = await response.json();
            return this.formatTracks(data.results || []);
        } catch (error) {
            console.error('Search error:', error);
            return [];
        }
    }

    async getFeaturedTracks(limit = 20) {
        const params = new URLSearchParams({
            client_id: this.clientId,
            format: 'json',
            limit: limit,
            featured: 'true',
            include: 'musicinfo',
            imagesize: '300'
        });

        try {
            const response = await fetch(`${this.baseUrl}/tracks/?${params}`);
            const data = await response.json();
            return this.formatTracks(data.results || []);
        } catch (error) {
            console.error('Featured tracks error:', error);
            return [];
        }
    }

    async getPopularTracks(limit = 20) {
        const params = new URLSearchParams({
            client_id: this.clientId,
            format: 'json',
            limit: limit,
            order: 'popularity_week',
            include: 'musicinfo',
            imagesize: '300'
        });

        try {
            const response = await fetch(`${this.baseUrl}/tracks/?${params}`);
            const data = await response.json();
            return this.formatTracks(data.results || []);
        } catch (error) {
            console.error('Popular tracks error:', error);
            return [];
        }
    }

    async getTracksByGenre(genre, limit = 20) {
        const params = new URLSearchParams({
            client_id: this.clientId,
            format: 'json',
            limit: limit,
            tags: genre,
            include: 'musicinfo',
            imagesize: '300'
        });

        try {
            const response = await fetch(`${this.baseUrl}/tracks/?${params}`);
            const data = await response.json();
            return this.formatTracks(data.results || []);
        } catch (error) {
            console.error('Genre tracks error:', error);
            return [];
        }
    }

    formatTracks(tracks) {
        return tracks.map(track => ({
            id: track.id,
            title: track.name,
            artist: track.artist_name,
            album: track.album_name,
            duration: track.duration,
            audioUrl: track.audio,
            audioDownloadUrl: track.audiodownload,
            cover: track.album_image || track.image,
            releaseDate: track.releasedate,
            license: track.license_ccurl,
            tags: track.musicinfo
                }));
    }
}

class SoothingPlayer {
    constructor() {
        this.jamendo = new JamendoService();
        this.currentTrack = null;
        this.currentPlaylist = [];
        this.currentIndex = 0;
        this.isPlaying = false;
        this.isShuffled = false;
        this.repeatMode = 'none'; 
        this.volume = 0.7;
        this.playlists = JSON.parse(localStorage.getItem('soothing_playlists')) || [];
        
        this.initializeElements();
        this.bindEvents();
        this.initializeApp();
    }

    initializeElements() {
        // Audio
        this.audio = document.getElementById('audioPlayer');
        
        // Navigation
        this.navItems = document.querySelectorAll('.nav-item');
        this.viewContainers = document.querySelectorAll('.view-container');
        
        // Search
        this.searchInput = document.getElementById('searchInput');
        this.searchLoading = document.getElementById('searchLoading');
        this.searchResults = document.getElementById('searchResults');
        
        // Content areas
        this.featuredTracks = document.getElementById('featuredTracks');
        this.popularTracks = document.getElementById('popularTracks');
        this.genreGrid = document.getElementById('genreGrid');
        this.genreResults = document.getElementById('genreResults');
        
        // Player controls
        this.playPauseBtn = document.getElementById('playPauseBtn');
        this.prevBtn = document.getElementById('prevBtn');
        this.nextBtn = document.getElementById('nextBtn');
        this.shuffleBtn = document.getElementById('shuffleBtn');
        this.repeatBtn = document.getElementById('repeatBtn');
        
        // Progress and volume
        this.progressSlider = document.getElementById('progressSlider');
        this.volumeSlider = document.getElementById('volumeSlider');
        this.currentTime = document.getElementById('currentTime');
        this.totalTime = document.getElementById('totalTime');
        
        // Track info
        this.currentTrackName = document.getElementById('currentTrackName');
        this.currentTrackArtist = document.getElementById('currentTrackArtist');
        this.currentTrackImage = document.getElementById('currentTrackImage');
        this.placeholderImage = document.getElementById('placeholderImage');
        
        // Status
        this.connectionStatus = document.getElementById('connectionStatus');
        this.trackCount = document.getElementById('trackCount');
        this.loadingOverlay = document.getElementById('loadingOverlay');
    }

    bindEvents() {
        // Navigation
        this.navItems.forEach(item => {
            item.addEventListener('click', () => this.switchView(item.dataset.view));
        });

        // Search
        this.searchInput.addEventListener('input', this.debounce(() => {
            this.performSearch();
        }, 500));

        // Player controls
        this.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
        this.prevBtn.addEventListener('click', () => this.previousTrack());
        this.nextBtn.addEventListener('click', () => this.nextTrack());
        this.shuffleBtn.addEventListener('click', () => this.toggleShuffle());
        this.repeatBtn.addEventListener('click', () => this.toggleRepeat());

        // Audio events
        this.audio.addEventListener('loadedmetadata', () => this.updateTrackInfo());
        this.audio.addEventListener('timeupdate', () => this.updateProgress());
        this.audio.addEventListener('ended', () => this.handleTrackEnd());
        this.audio.addEventListener('error', (e) => this.handleAudioError(e));

        // Progress and volume
        this.progressSlider.addEventListener('input', () => this.seekTo());
        this.volumeSlider.addEventListener('input', () => this.setVolume());

        // Load more buttons
        document.getElementById('loadFeaturedBtn').addEventListener('click', () => this.loadMoreFeatured());
        document.getElementById('loadPopularBtn').addEventListener('click', () => this.loadMorePopular());
        document.getElementById('refreshBtn').addEventListener('click', () => this.refreshContent());
    }

    async initializeApp() {
        this.showLoading(true);
        
        // Test Jamendo connection
        const connected = await this.jamendo.testConnection();
        this.updateConnectionStatus(connected);
        
        if (connected) {
            await this.loadInitialContent();
            this.generateGenreGrid();
        } else {
            this.showConnectionError();
        }
        
        this.showLoading(false);
        this.audio.volume = this.volume;
    }

    async loadInitialContent() {
        try {
            // Load featured tracks
            const featured = await this.jamendo.getFeaturedTracks(12);
            this.renderTracks(featured, this.featuredTracks);
            
            // Load popular tracks
            const popular = await this.jamendo.getPopularTracks(12);
            this.renderTracks(popular, this.popularTracks);
            
            // Update track count
            this.trackCount.textContent = (featured.length + popular.length).toString();
        } catch (error) {
            console.error('Failed to load initial content:', error);
        }
    }

    renderTracks(tracks, container) {
        if (!tracks || tracks.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-music"></i>
                    <p>No tracks available</p>
                </div>
            `;
            return;
        }

        container.innerHTML = tracks.map(track => `
            <div class="track-card" data-track-id="${track.id}">
                <div class="track-image">
                    <img src="${track.cover || '/api/placeholder/200/200'}" alt="${track.title}" loading="lazy">
                    <div class="play-overlay">
                        <button class="play-btn" onclick="player.playTrack('${track.id}')">
                            <i class="fas fa-play"></i>
                        </button>
                    </div>
                </div>
                <div class="track-info">
                    <h3 class="track-title" title="${track.title}">${this.truncateText(track.title, 30)}</h3>
                    <p class="track-artist" title="${track.artist}">${this.truncateText(track.artist, 25)}</p>
                    <div class="track-meta">
                        <span class="duration">${this.formatDuration(track.duration)}</span>
                        <div class="track-actions">
                            <button class="action-btn" onclick="player.addToPlaylist('${track.id}')" title="Add to playlist">
                                <i class="fas fa-plus"></i>
                            </button>
                            <button class="action-btn" onclick="player.downloadTrack('${track.id}')" title="Download">
                                <i class="fas fa-download"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `).join('');

        // Store tracks for playback
        tracks.forEach(track => {
            if (!this.currentPlaylist.find(t => t.id === track.id)) {
                this.currentPlaylist.push(track);
            }
        });
    }

    async performSearch() {
        const query = this.searchInput.value.trim();
        if (!query) {
            this.searchResults.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <h3>Search for music</h3>
                    <p>Discover thousands of free tracks from independent artists</p>
                </div>
            `;
            return;
        }

        this.searchLoading.style.display = 'block';
        this.switchView('search');

        try {
            const results = await this.jamendo.searchTracks(query, { limit: 24 });
            this.renderTracks(results, this.searchResults);
        } catch (error) {
            console.error('Search failed:', error);
            this.searchResults.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Search failed</h3>
                    <p>Please try again later</p>
                </div>
            `;
        } finally {
            this.searchLoading.style.display = 'none';
        }
    }

    generateGenreGrid() {
        const genres = [
            { name: 'Rock', icon: 'fas fa-guitar', tag: 'rock', color: '#e74c3c' },
            { name: 'Electronic', icon: 'fas fa-bolt', tag: 'electronic', color: '#3498db' },
            { name: 'Jazz', icon: 'fas fa-saxophone', tag: 'jazz', color: '#f39c12' },
            { name: 'Classical', icon: 'fas fa-music', tag: 'classical', color: '#9b59b6' },
            { name: 'Pop', icon: 'fas fa-star', tag: 'pop', color: '#e91e63' },
            { name: 'Ambient', icon: 'fas fa-cloud', tag: 'ambient', color: '#1abc9c' },
            { name: 'Folk', icon: 'fas fa-leaf', tag: 'folk', color: '#27ae60' },
            { name: 'Hip Hop', icon: 'fas fa-microphone', tag: 'hiphop', color: '#34495e' }
        ];

        this.genreGrid.innerHTML = genres.map(genre => `
            <div class="genre-card" onclick="player.loadGenre('${genre.tag}')" style="--genre-color: ${genre.color}">
                <div class="genre-icon">
                    <i class="${genre.icon}"></i>
                </div>
                <h3>${genre.name}</h3>
            </div>
        `).join('');
    }

    async loadGenre(genreTag) {
        this.switchView('genres');
        this.genreResults.style.display = 'block';
        this.genreResults.innerHTML = `
            <div class="loading-placeholder">
                <i class="fas fa-spinner fa-spin"></i>
                <p>Loading ${genreTag} tracks...</p>
            </div>
        `;

        try {
            const tracks = await this.jamendo.getTracksByGenre(genreTag, 24);
            this.renderTracks(tracks, this.genreResults);
        } catch (error) {
            console.error('Failed to load genre tracks:', error);
            this.genreResults.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Failed to load tracks</h3>
                    <p>Please try again later</p>
                </div>
            `;
        }
    }

    playTrack(trackId) {
        const track = this.currentPlaylist.find(t => t.id === trackId);
        if (!track) return;

        this.currentTrack = track;
        this.currentIndex = this.currentPlaylist.indexOf(track);
        
        this.audio.src = track.audioUrl;
        this.audio.load();
        this.audio.play();
        
        this.updateNowPlaying();
        this.updatePlayButton(true);
        this.isPlaying = true;
    }

    togglePlayPause() {
        if (!this.currentTrack) {
            // Play first track if none selected
            if (this.currentPlaylist.length > 0) {
                this.playTrack(this.currentPlaylist[0].id);
            }
            return;
        }

        if (this.isPlaying) {
            this.audio.pause();
            this.isPlaying = false;
            this.updatePlayButton(false);
        } else {
            this.audio.play();
            this.isPlaying = true;
            this.updatePlayButton(true);
        }
    }

    previousTrack() {
        if (this.currentPlaylist.length === 0) return;
        
        let newIndex = this.currentIndex - 1;
        if (newIndex < 0) {
            newIndex = this.currentPlaylist.length - 1;
        }
        
        this.playTrack(this.currentPlaylist[newIndex].id);
    }

    nextTrack() {
        if (this.currentPlaylist.length === 0) return;
        
        let newIndex;
        if (this.isShuffled) {
            newIndex = Math.floor(Math.random() * this.currentPlaylist.length);
        } else {
            newIndex = this.currentIndex + 1;
            if (newIndex >= this.currentPlaylist.length) {
                newIndex = 0;
            }
        }
        
        this.playTrack(this.currentPlaylist[newIndex].id);
    }

    handleTrackEnd() {
        if (this.repeatMode === 'one') {
            this.audio.currentTime = 0;
            this.audio.play();
        } else if (this.repeatMode === 'all' || this.currentIndex < this.currentPlaylist.length - 1) {
            this.nextTrack();
        } else {
            this.isPlaying = false;
            this.updatePlayButton(false);
        }
    }

    updateNowPlaying() {
        if (!this.currentTrack) return;
        
        this.currentTrackName.textContent = this.currentTrack.title;
        this.currentTrackArtist.textContent = this.currentTrack.artist;
        
        if (this.currentTrack.cover) {
            this.currentTrackImage.src = this.currentTrack.cover;
            this.currentTrackImage.style.display = 'block';
            this.placeholderImage.style.display = 'none';
        } else {
            this.currentTrackImage.style.display = 'none';
            this.placeholderImage.style.display = 'flex';
        }
    }

    updatePlayButton(playing) {
        const icon = this.playPauseBtn.querySelector('i');
        icon.className = playing ? 'fas fa-pause' : 'fas fa-play';
    }

    updateProgress() {
        if (!this.audio.duration) return;
        
        const progress = (this.audio.currentTime / this.audio.duration) * 100;
        this.progressSlider.value = progress;
        
        this.currentTime.textContent = this.formatTime(this.audio.currentTime);
        this.totalTime.textContent = this.formatTime(this.audio.duration);
    }

    seekTo() {
        if (!this.audio.duration) return;
        
        const seekTime = (this.progressSlider.value / 100) * this.audio.duration;
        this.audio.currentTime = seekTime;
    }

    setVolume() {
        this.volume = this.volumeSlider.value / 100;
        this.audio.volume = this.volume;
        
        const muteBtn = document.getElementById('muteBtn');
        const icon = muteBtn.querySelector('i');
        
        if (this.volume === 0) {
            icon.className = 'fas fa-volume-mute';
        } else if (this.volume < 0.5) {
            icon.className = 'fas fa-volume-down';
        } else {
            icon.className = 'fas fa-volume-up';
        }
    }

    switchView(viewName) {
        this.navItems.forEach(item => {
            item.classList.toggle('active', item.dataset.view === viewName);
        });
        
        this.viewContainers.forEach(view => {
            view.style.display = view.id === `${viewName}
            View` ? 'block' : 'none';
        });
    }

    toggleShuffle() {
        this.isShuffled = !this.isShuffled;
        this.shuffleBtn.classList.toggle('active', this.isShuffled);
        this.showNotification(this.isShuffled ? 'Shuffle enabled' : 'Shuffle disabled');
    }

    toggleRepeat() {
        const modes = ['none', 'all', 'one'];
        const currentIndex = modes.indexOf(this.repeatMode);
        this.repeatMode = modes[(currentIndex + 1) % modes.length];
        
        this.repeatBtn.classList.remove('active', 'repeat-one');
        
        if (this.repeatMode === 'all') {
            this.repeatBtn.classList.add('active');
        } else if (this.repeatMode === 'one') {
            this.repeatBtn.classList.add('active', 'repeat-one');
        }
        
        this.showNotification(`Repeat: ${this.repeatMode}`);
    }

    updateConnectionStatus(connected) {
        const status = this.connectionStatus;
        const icon = status.querySelector('i');
        const text = status.querySelector('span');
        
        if (connected) {
            icon.className = 'fas fa-circle connected';
            text.textContent = 'Connected to Jamendo';
            status.classList.add('connected');
        } else {
            icon.className = 'fas fa-circle disconnected';
            text.textContent = 'Connection failed';
            status.classList.add('disconnected');
        }
    }

    showLoading(show) {
        this.loadingOverlay.style.display = show ? 'flex' : 'none';
    }

    showNotification(message) {
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.textContent = message;
        document.body.appendChild(notification);

        setTimeout(() => notification.classList.add('show'), 100);
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => document.body.removeChild(notification), 300);
        }, 3000);
    }

    // Utility functions
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    formatDuration(seconds) {
        return this.formatTime(seconds);
    }

    truncateText(text, maxLength) {
        return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
    }

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    handleAudioError(error) {
        console.error('Audio error:', error);
        this.showNotification('Failed to play track');
        this.nextTrack();
    }

    async refreshContent() {
        this.showLoading(true);
        await this.loadInitialContent();
        this.showLoading(false);
        this.showNotification('Content refreshed');
    }

    addToPlaylist(trackId) {
        this.showNotification('Playlist feature coming soon!');
    }

    downloadTrack(trackId) {
        const track = this.currentPlaylist.find(t => t.id === trackId);
        if (track && track.audioDownloadUrl) {
            window.open(track.audioDownloadUrl, '_blank');
        } else {
            this.showNotification('Download not available for this track');
        }
    }

    async loadMoreFeatured() {
        this.showNotification('Loading more tracks...');
    }

    async loadMorePopular() {
        this.showNotification('Loading more tracks...');
    }
}

let player;
document.addEventListener('DOMContentLoaded', () => {
    player = new SoothingPlayer();
});
