use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
    #[env("SENTRY_DSN")]
    pub dsn: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct Turn {
    #[env("TURN_URL")]
    pub url: Option<String>,
    #[env("TURN_USERNAME")]
    pub username: Option<String>,
    #[env("TURN_CREDENTIAL")]
    pub credential: Option<String>,
}
