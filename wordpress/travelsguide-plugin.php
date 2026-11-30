<?php
/*
Plugin Name: travelSguide Core
Description: Sistema de gestão de passeios e reservas com pagamento Pix manual para WordPress.
Version: 1.0
Author: SoftDesk
*/

// 1. Registrar Post Types (Passeios e Reservas)
function tg_register_post_types() {
    register_post_type('tour', [
        'labels' => [
            'name' => 'Passeios',
            'singular_name' => 'Passeio',
            'add_new' => 'Adicionar Novo Passeio',
            'add_new_item' => 'Adicionar Novo Passeio',
            'edit_item' => 'Editar Passeio',
            'new_item' => 'Novo Passeio',
            'view_item' => 'Ver Passeio',
            'search_items' => 'Procurar Passeios',
            'not_found' => 'Nenhum passeio encontrado',
            'not_found_in_trash' => 'Nenhum passeio na lixeira'
        ],
        'public' => true,
        'has_archive' => true,
        'menu_icon' => 'dashicons-location-alt',
        'supports' => ['title', 'editor', 'thumbnail', 'excerpt'],
        'show_in_rest' => true, // Habilita o Gutenberg
    ]);

    register_post_type('booking', [
        'labels' => [
            'name' => 'Reservas',
            'singular_name' => 'Reserva',
            'add_new' => 'Adicionar Nova Reserva',
            'edit_item' => 'Editar Reserva',
            'view_item' => 'Ver Reserva'
        ],
        'public' => false,
        'show_ui' => true,
        'menu_icon' => 'dashicons-calendar-alt',
        'supports' => ['title'],
        'capability_type' => 'post',
        'capabilities' => array(
            'create_posts' => false, // Reservas são criadas via formulário
        ),
        'map_meta_cap' => true,
    ]);
}
add_action('init', 'tg_register_post_types');

// 2. Campos Customizados (Metaboxes)
function tg_add_custom_meta_boxes() {
    add_meta_box('tour_details', 'Detalhes do Passeio', 'tg_tour_meta_callback', 'tour', 'normal', 'high');
    add_meta_box('booking_details', 'Detalhes da Reserva', 'tg_booking_meta_callback', 'booking', 'normal', 'high');
}
add_action('add_meta_boxes', 'tg_add_custom_meta_boxes');

function tg_tour_meta_callback($post) {
    wp_nonce_field('tg_save_tour_meta', 'tg_tour_nonce');
    $price = get_post_meta($post->ID, '_tour_price', true);
    $location = get_post_meta($post->ID, '_tour_location', true);
    $dates = get_post_meta($post->ID, '_tour_dates', true);
    ?>
    <p>
        <label for="tour_price"><strong>Preço (R$):</strong></label><br>
        <input type="number" id="tour_price" name="tour_price" value="<?php echo esc_attr($price); ?>" step="0.01" style="width:100%;">
    </p>
    <p>
        <label for="tour_location"><strong>Localização:</strong></label><br>
        <input type="text" id="tour_location" name="tour_location" value="<?php echo esc_attr($location); ?>" style="width:100%;">
    </p>
    <p>
        <label for="tour_dates"><strong>Datas Disponíveis (separadas por vírgula):</strong></label><br>
        <input type="text" id="tour_dates" name="tour_dates" value="<?php echo esc_attr($dates); ?>" placeholder="YYYY-MM-DD, YYYY-MM-DD" style="width:100%;">
    </p>
    <?php
}

function tg_booking_meta_callback($post) {
    $status = get_post_meta($post->ID, '_booking_status', true);
    $amount = get_post_meta($post->ID, '_booking_amount', true);
    $date = get_post_meta($post->ID, '_booking_date', true);
    $customer = get_post_meta($post->ID, '_booking_customer', true);
    ?>
    <p><strong>Status:</strong> <?php echo esc_html($status ?: 'Pendente'); ?></p>
    <p><strong>Valor:</strong> R$ <?php echo esc_html($amount); ?></p>
    <p><strong>Data do Passeio:</strong> <?php echo esc_html($date); ?></p>
    <p><strong>Cliente:</strong> <?php echo esc_html($customer); ?></p>
    <?php
}

function tg_save_tour_meta($post_id) {
    if (!isset($_POST['tg_tour_nonce']) || !wp_verify_nonce($_POST['tg_tour_nonce'], 'tg_save_tour_meta')) return;
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) return;
    
    if (isset($_POST['tour_price'])) update_post_meta($post_id, '_tour_price', sanitize_text_field($_POST['tour_price']));
    if (isset($_POST['tour_location'])) update_post_meta($post_id, '_tour_location', sanitize_text_field($_POST['tour_location']));
    if (isset($_POST['tour_dates'])) update_post_meta($post_id, '_tour_dates', sanitize_text_field($_POST['tour_dates']));
}
add_action('save_post', 'tg_save_tour_meta');

// 3. Shortcode para Listar Passeios [travelsguide_tours]
function tg_list_tours_shortcode() {
    $query = new WP_Query(['post_type' => 'tour', 'posts_per_page' => -1]);
    
    ob_start();
    ?>
    <div class="tg-container" style="max-width: 1200px; margin: 0 auto; padding: 20px; font-family: 'Inter', sans-serif;">
        <div class="tg-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 30px;">
            <?php while ($query->have_posts()) : $query->the_post(); 
                $price = get_post_meta(get_the_ID(), '_tour_price', true);
                $location = get_post_meta(get_the_ID(), '_tour_location', true);
                $img = get_the_post_thumbnail_url(get_the_ID(), 'large') ?: 'https://picsum.photos/seed/'.get_the_ID().'/800/600';
            ?>
                <div class="tg-card" style="background: #fff; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.05); border: 1px solid #f0f0f0; transition: transform 0.3s ease;">
                    <div style="height: 200px; overflow: hidden;">
                        <img src="<?php echo esc_url($img); ?>" style="width: 100%; h-height: 100%; object-fit: cover;">
                    </div>
                    <div style="padding: 24px;">
                        <span style="color: #2563eb; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">📍 <?php echo esc_html($location); ?></span>
                        <h3 style="margin: 10px 0; font-size: 20px; font-weight: 800; color: #18181b;"><?php the_title(); ?></h3>
                        <p style="color: #71717a; font-size: 14px; line-height: 1.6; margin-bottom: 20px;"><?php echo wp_trim_words(get_the_excerpt(), 15); ?></p>
                        <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 15px; border-top: 1px solid #f4f4f5;">
                            <div>
                                <span style="font-size: 10px; color: #a1a1aa; display: block; text-transform: uppercase;">A partir de</span>
                                <span style="font-size: 20px; font-weight: 900; color: #2563eb;">R$ <?php echo esc_html($price); ?></span>
                            </div>
                            <a href="<?php the_permalink(); ?>" style="background: #18181b; color: #fff; padding: 12px 20px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 14px;">Reservar</a>
                        </div>
                    </div>
                </div>
            <?php endwhile; wp_reset_postdata(); ?>
        </div>
    </div>
    <?php
    return ob_get_clean();
}
add_shortcode('travelsguide_tours', 'tg_list_tours_shortcode');

// 4. CSS Básico para o Plugin
function tg_plugin_styles() {
    echo '<style>
        .tg-card:hover { transform: translateY(-5px); }
        @media (max-width: 768px) { .tg-grid { grid-template-columns: 1fr !important; } }
    </style>';
}
add_action('wp_head', 'tg_plugin_styles');
