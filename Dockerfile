FROM php:8.2-apache

# Enable Apache mod_rewrite
RUN a2enmod rewrite

# Install cURL extension (for web scraping)
RUN apt-get update && apt-get install -y \
    libcurl4-openssl-dev \
    && docker-php-ext-install curl \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Copy demo files to Apache web root
COPY . /var/www/html/

# Remove deployment files from web root
RUN rm -f /var/www/html/Dockerfile /var/www/html/render.yaml /var/www/html/README.md

# Set permissions
RUN chown -R www-data:www-data /var/www/html

# Expose port
EXPOSE 10000

# Start Apache with dynamic PORT from Render
CMD sed -i "s/Listen 80/Listen ${PORT:-10000}/" /etc/apache2/ports.conf && \
    sed -i "s/:80/:${PORT:-10000}/" /etc/apache2/sites-available/000-default.conf && \
    apache2-foreground
