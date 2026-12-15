# frozen_string_literal: true

require "jekyll"

module PortfolioPreview
  private

  def webrick_opts(options)
    portfolio_path = "#{options.fetch('baseurl')}/portfolio/"
    super.merge(RequestCallback: lambda do |request, _response|
      # Serve the portfolio at the bare root. Jekyll still owns all blog URLs.
      request.path.replace(portfolio_path) if request.path == "/"
    end)
  end
end

Dir.chdir(File.expand_path("..", __dir__))
Jekyll::Commands::Serve.singleton_class.prepend(PortfolioPreview)

Jekyll::Commands::Serve.start(
  "config" => ["_config.yml", "_config.preview.yml"],
  "destination" => "_site/local",
  "host" => "127.0.0.1",
  "port" => Integer(ENV.fetch("BLOG_PREVIEW_PORT", "4000")),
  "show_drafts" => true,
  "serving" => true,
  "watch" => true,
  "livereload" => true,
  "livereload_port" => Integer(ENV.fetch("BLOG_LIVERELOAD_PORT", "35729"))
)
